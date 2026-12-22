import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/core/mongodb";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/business/customers - the customer directory.
 *
 * Customers module. Everyone who ordered, booked, signed up or was
 * added manually shows up here, with wallet balance, points, active
 * membership and order stats. `?q=` searches name/phone/email, and
 * status/membership/source narrow the list. `?page=&limit=` paginates
 * the result; without `page` the full search list is returned for
 * the POS customer picker.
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
    const db = getDb();

    const url = new URL(request.url);

    const q = String(url.searchParams.get("q") || "").trim();

    const like = `%${q.toLowerCase()}%`;

    const status = String(url.searchParams.get("status") || "");

    const membership = String(url.searchParams.get("membership") || "");

    const source = String(url.searchParams.get("source") || "");

    /* The POS resolves a scanned customer QR to one customer by id. */
    const idFilter = String(url.searchParams.get("id") || "").trim();

    const conditions = [
      `c."tenantId" = $1`,
      `(
        $2 = ''
        OR LOWER(COALESCE(c.name, '')) LIKE $3
        OR c.phone LIKE $3
        OR LOWER(COALESCE(c.email, '')) LIKE $3
      )`,
    ];

    const params = [user.tenantId, q, like];

    if (idFilter) {
      params.push(idFilter);

      conditions.push(`c.id = $${params.length}`);
    }

    if (status === "active" || status === "inactive") {
      conditions.push(
        status === "active"
          ? 'c."isActive" IS NOT FALSE'
          : 'c."isActive" IS FALSE',
      );
    }

    if (membership === "member" || membership === "none") {
      conditions.push(
        membership === "member"
          ? 'cm."planId" IS NOT NULL'
          : 'cm."planId" IS NULL',
      );
    }

    /* Customers holding wallet money (the Wallets stat on the list). */
    if (url.searchParams.get("wallet") === "1") {
      conditions.push('c."walletBalance" > 0');
    }

    /* Customers who owe money (the Outstanding stat on the list). */
    if (url.searchParams.get("outstanding") === "1") {
      conditions.push('c."outstandingAmount" > 0.009');
    }

    if (["order", "booking", "signup", "walkin"].includes(source)) {
      params.push(source);

      conditions.push(`c.source = $${params.length}`);
    }

    const where = conditions.join(" AND ");

    const activeMembership = `
      LEFT JOIN LATERAL (
        SELECT m."planId", m."expiresAt"
        FROM customer_memberships m
        WHERE m."customerId" = c.id
          AND m.status = 'active'
        ORDER BY m."createdAt" DESC
        LIMIT 1
      ) cm ON true
    `;

    const paginate = url.searchParams.has("page");

    const requestedLimit = Number(url.searchParams.get("limit"));

    const limit = paginate
      ? Math.min(
          Math.max(
            Number.isFinite(requestedLimit) && requestedLimit > 0
              ? requestedLimit
              : 25,
            1,
          ),
          100,
        )
      : 500;

    const page = paginate
      ? Math.max(Number(url.searchParams.get("page")) || 1, 1)
      : 1;

    const offset = (page - 1) * limit;

    const { rows } = await db.query(
      `
        SELECT
          c.id,
          c.phone,
          c.name,
          c.email,
          c.source,
          c."walletBalance",
          c."outstandingAmount",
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
        ${activeMembership}
        LEFT JOIN membership_plans mp ON mp.id = cm."planId"
        WHERE ${where}
        ORDER BY
          COALESCE(c."lastSeenAt", c."createdAt") DESC,
          c.id ASC
        LIMIT $${params.length + 1}::int OFFSET $${params.length + 2}::int
      `,
      [...params, limit, offset],
    );

    const { rows: countRows } = await db.query(
      `
        SELECT COUNT(*)::int AS total
        FROM customers c
        ${activeMembership}
        WHERE ${where}
      `,
      params,
    );

    const total = Number(countRows[0]?.total || 0);

    const { rows: statsRows } = await db.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE "walletBalance" > 0)::int AS "walletHolders",
          COUNT(*) FILTER (WHERE "outstandingAmount" > 0.009)::int AS "outstandingCustomers",
          COALESCE(SUM("outstandingAmount") FILTER (WHERE "outstandingAmount" > 0.009), 0) AS "outstandingTotal"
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
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      stats: {
        total: Number(statsRows[0]?.total || 0),
        walletHolders: Number(statsRows[0]?.walletHolders || 0),
        outstandingCustomers: Number(statsRows[0]?.outstandingCustomers || 0),
        outstandingTotal: Math.round(Number(statsRows[0]?.outstandingTotal || 0) * 100) / 100,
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
    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.customerRecord, body);
    if (invalid) return invalid;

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
