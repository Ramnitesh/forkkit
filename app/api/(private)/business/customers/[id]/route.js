import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireModule, requireAuth } from "@/api/_lib/auth";

/**
 * GET /api/business/customers/:id — profile with orders, wallet
 * ledger and membership history.
 */
export async function GET(request, { params }) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    const { rows: customerRows } = await db.query(
      `
        SELECT
          c.id, c.phone, c.name, c.email, c.source, c."walletBalance",
          c.points, c."lifetimeSpend", c."isActive", c."createdAt", c."lastSeenAt",
          mp.name AS "membershipName",
          cm."expiresAt" AS "membershipExpiresAt"
        FROM customers c
        LEFT JOIN LATERAL (
          SELECT m."planId", m."expiresAt"
          FROM customer_memberships m
          WHERE m."customerId" = c.id AND m.status = 'active'
          ORDER BY m."createdAt" DESC
          LIMIT 1
        ) cm ON true
        LEFT JOIN membership_plans mp ON mp.id = cm."planId"
        WHERE c.id = $1 AND c."tenantId" = $2
        LIMIT 1
      `,
      [id, user.tenantId],
    );

    const customer = customerRows[0];

    if (!customer) return err("Customer not found", 404);

    const [orders, wallet, memberships] = await Promise.all([
      db.query(
        `
          SELECT id, mode, total, status, "createdAt"
          FROM orders
          WHERE "customerId" = $1
          ORDER BY "createdAt" DESC
          LIMIT 25
        `,
        [id],
      ),
      db.query(
        `
          SELECT type, amount, reason, "balanceAfter", "createdAt"
          FROM wallet_transactions
          WHERE "customerId" = $1
          ORDER BY "createdAt" DESC
          LIMIT 25
        `,
        [id],
      ),
      db.query(
        `
          SELECT m.id, m.status, m."pricePaid", m."paymentType",
                 m."startedAt", m."expiresAt",
                 p.name AS "planName"
          FROM customer_memberships m
          JOIN membership_plans p ON p.id = m."planId"
          WHERE m."customerId" = $1
          ORDER BY m."createdAt" DESC
          LIMIT 25
        `,
        [id],
      ),
    ]);

    return json({
      customer,
      orders: orders.rows,
      walletTransactions: wallet.rows,
      memberships: memberships.rows,
    });
  } catch (e) {
    console.error("Customer detail error:", e);
    return err("Failed to load customer", 500);
  }
}

/**
 * PATCH /api/business/customers/:id — edit profile or toggle active.
 * Owner/manager always pass; staff need the "customers:edit" grant.
 */
export async function PATCH(request, { params }) {
  const { user, error } = await requireModule(
    request,
    "customers",
    "customers",
    "edit",
  );

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    const body = await request.json();

    const setParts = [];

    const values = [];

    let index = 1;

    if (body.name !== undefined) {
      const name = String(body.name || "").trim();

      if (!name) return err("Name cannot be empty", 400);

      setParts.push(`"name"=$${index++}`);
      values.push(name);
    }

    if (body.email !== undefined) {
      setParts.push(`"email"=$${index++}`);
      values.push(String(body.email || "").trim() || null);
    }

    if (body.isActive !== undefined) {
      setParts.push(`"isActive"=$${index++}`);
      values.push(Boolean(body.isActive));
    }

    if (!setParts.length) return err("Nothing to update", 400);

    setParts.push(`"lastSeenAt"=$${index++}`);
    values.push(new Date().toISOString());

    values.push(id, user.tenantId);

    const { rows } = await db.query(
      `
        UPDATE customers
        SET ${setParts.join(", ")}
        WHERE id = $${index++} AND "tenantId" = $${index}
        RETURNING id
      `,
      values,
    );

    if (!rows[0]) return err("Customer not found", 404);

    return json({ success: true });
  } catch (e) {
    console.error("Customer update error:", e);
    return err("Failed to update customer", 500);
  }
}
