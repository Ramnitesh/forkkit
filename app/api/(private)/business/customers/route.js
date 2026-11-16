import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/mongodb";
import { normalizePhone, phoneLookupValues } from "@/lib/phone";

import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";

/**
 * GET /api/business/customers - the customer directory.
 *
 * Customers module. Everyone who ordered, booked, signed up or was
 * added manually shows up here, with wallet balance, points, active
 * membership and order stats. `?q=` searches name/phone/email.
 */
export async function GET(request) {
  /*
   * Any-of grants: the Customers page needs "customers", but the POS
   * customer picker also searches this directory - that's part of
   * taking an order, so "orders" staff pass too.
   */
  const { user, error, upgradeRequired } = await requireModule(
    request,
    "customers",
    ["customers", "orders"],
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const url = new URL(request.url);

    const q = String(url.searchParams.get("q") || "").trim();

    const like = `%${q.toLowerCase()}%`;

    const { rows } = await db.query(
      `
        SELECT
          c.id,
          c.phone,
          c.name,
          c.email,
          c.source,
          c."walletBalance",
          c.points,
          c."lifetimeSpend",
          c."isActive",
          c."createdAt",
          c."lastSeenAt",
          c."lastLoginAt",
          mp.name AS "membershipName",
          cm."expiresAt" AS "membershipExpiresAt",
          (
            SELECT COUNT(*)::int
            FROM orders o
            WHERE o."customerId" = c.id
              AND o.status NOT IN ('cancelled')
          ) AS "ordersCount",
          (
            SELECT MAX(o."createdAt")
            FROM orders o
            WHERE o."customerId" = c.id
          ) AS "lastOrderAt",
          (
            SELECT COUNT(*)::int
            FROM storefront_visits v
            WHERE v."customerId" = c.id
          ) AS "visitsCount",
          (
            SELECT MAX(v."createdAt")
            FROM storefront_visits v
            WHERE v."customerId" = c.id
          ) AS "lastVisitAt"
        FROM customers c
        LEFT JOIN LATERAL (
          SELECT m."planId", m."expiresAt"
          FROM customer_memberships m
          WHERE m."customerId" = c.id
            AND m.status = 'active'
          ORDER BY m."createdAt" DESC
          LIMIT 1
        ) cm ON true
        LEFT JOIN membership_plans mp ON mp.id = cm."planId"
        WHERE c."tenantId" = $1
          AND (
            $2 = ''
            OR LOWER(COALESCE(c.name, '')) LIKE $3
            OR c.phone LIKE $3
            OR LOWER(COALESCE(c.email, '')) LIKE $3
          )
        ORDER BY
          COALESCE(c."lastSeenAt", c."createdAt") DESC
        LIMIT 500
      `,
      [user.tenantId, q, like],
    );

    const { rows: statsRows } = await db.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE "walletBalance" > 0)::int AS "walletHolders"
        FROM customers
        WHERE "tenantId" = $1
      `,
      [user.tenantId],
    );

    const { rows: memberRows } = await db.query(
      `
        SELECT COUNT(DISTINCT "customerId")::int AS members
        FROM customer_memberships
        WHERE "tenantId" = $1 AND status = 'active'
      `,
      [user.tenantId],
    );

    return json({
      customers: rows,
      stats: {
        total: Number(statsRows[0]?.total || 0),
        walletHolders: Number(statsRows[0]?.walletHolders || 0),
        members: Number(memberRows[0]?.members || 0),
      },
    });
  } catch (e) {
    console.error("Customers list error:", e);
    return err("Failed to load customers", 500);
  }
}

/**
 * POST /api/business/customers - add a customer manually (walk-in).
 *
 * Body: { name, phone, email? }
 */
export async function POST(request) {
  const { user, error } = await requireModule(
    request,
    "customers",
    "customers",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json();

    const name = String(body.name || "").trim();

    const phone = normalizePhone(body.phone);

    const email = String(body.email || "").trim() || null;

    if (!name) return err("Customer name is required", 400);

    if (!phone) return err("A valid phone number is required", 400);

    const { rows: existing } = await db.query(
      `
        SELECT id FROM customers
        WHERE "tenantId" = $1 AND phone = ANY($2::text[])
        LIMIT 1
      `,
      [user.tenantId, phoneLookupValues(body.phone)],
    );

    if (existing[0]) {
      return err("A customer with this phone already exists", 409);
    }

    const id = uuid();

    const now = new Date().toISOString();

    await db.query(
      `
        INSERT INTO customers (id, "tenantId", phone, name, email, source, "createdAt")
        VALUES ($1, $2, $3, $4, $5, 'walkin', $6)
      `,
      [id, user.tenantId, phone, name, email, now],
    );

    return json({ success: true, customer: { id, name, phone, email } }, 201);
  } catch (e) {
    console.error("Customer create error:", e);
    return err("Failed to add customer", 500);
  }
}
