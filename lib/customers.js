import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "./mongodb";

/* =========================================================
   ENSURE CUSTOMER RECORD

   One customer account per phone per tenant. Called on every
   storefront order/booking so the business's Customers directory
   fills itself in — guests get a record too (they become real
   accounts if they later sign up with the same phone).
========================================================= */

/**
 * Find-or-create the customer for (tenantId, phone).
 *
 * - New phone  → inserts a row (source: 'order' | 'booking' | 'walkin' | 'signup').
 * - Known phone → refreshes the name/email when missing, stamps
 *   lastSeenAt, and returns the existing id.
 *
 * Returns the customerId (null when there isn't enough info).
 */
export async function ensureCustomerRecord({
  tenantId,
  phone,
  name = null,
  email = null,
  source = "walkin",
}) {
  if (!tenantId) return null;

  const cleanPhone = String(phone || "").replace(/\D/g, "");

  if (!cleanPhone) return null;

  await ensureSchema();

  const db = getDb();

  const now = new Date().toISOString();

  const cleanName = name ? String(name).trim() : null;

  const cleanEmail = email ? String(email).trim() : null;

  /*
   * Existing account for this phone?
   */
  const { rows } = await db.query(
    `
      SELECT id, name, email
      FROM customers
      WHERE "tenantId" = $1 AND phone = $2
      LIMIT 1
    `,
    [tenantId, cleanPhone],
  );

  if (rows[0]) {
    const existing = rows[0];

    /*
     * Backfill the name when the record was auto-created empty and a
     * newer action told us who this is.
     */
    const nextName =
      !existing.name && cleanName ? cleanName : existing.name;

    const nextEmail =
      !existing.email && cleanEmail ? cleanEmail : existing.email;

    await db.query(
      `
        UPDATE customers
        SET
          name = $3,
          email = $4,
          "lastSeenAt" = $5
        WHERE id = $1 AND "tenantId" = $2
      `,
      [existing.id, tenantId, nextName, nextEmail, now],
    );

    return existing.id;
  }

  const customerId = uuid();

  await db.query(
    `
      INSERT INTO customers (
        id,
        "tenantId",
        phone,
        name,
        email,
        source,
        "lastSeenAt",
        "createdAt"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
      ON CONFLICT ("tenantId", phone) DO UPDATE
        SET
          name = COALESCE(NULLIF(customers.name, ''), EXCLUDED.name),
          email = COALESCE(customers.email, EXCLUDED.email),
          "lastSeenAt" = EXCLUDED."lastSeenAt"
      RETURNING id
    `,
    [customerId, tenantId, cleanPhone, cleanName, cleanEmail, source, now],
  );

  return customerId;
}
