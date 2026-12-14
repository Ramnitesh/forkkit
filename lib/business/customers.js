import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "../core/mongodb";
import { normalizePhone, phoneLookupValues } from "../core/phone";

/* =========================================================
   CUSTOMER LOOKUP

   One customer account per phone per tenant. The phone IS the
   identity, so "which account does this number belong to" is the
   single most common question on this table - checkout, booking,
   the OTP gate and the storefront's "we already have this
   number" check all start here.
   ========================================================= */

/**
 * Read the customer account for (tenantId, phone), or null.
 *
 * The read-only counterpart to `ensureCustomerRecord`. Callers use it to
 * decide whether a number is already on file BEFORE writing anything, which
 * is what the OTP gate and the conditional name field both need.
 *
 * Returns `{ id, name, email }` - name and email can be null on a row that
 * was auto-created by an order which carried no contact details.
 */
export async function findCustomerByPhone({ tenantId, phone }) {
  if (!tenantId) return null;

  const cleanPhone = normalizePhone(phone);

  if (!cleanPhone) return null;

  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT id, name, email
      FROM customers
      WHERE "tenantId" = $1 AND phone = ANY($2::text[])
      LIMIT 1
    `,
    [tenantId, phoneLookupValues(phone)],
  );

  return rows[0] || null;
}

/* =========================================================
   ENSURE CUSTOMER RECORD

   One customer account per phone per tenant. Called on every
   storefront order/booking so the business's Customers directory
   fills itself in - guests get a record too (they become real
   accounts if they later sign up with the same phone).
========================================================= */

/**
 * Find-or-create the customer for (tenantId, phone).
 *
 * - New phone  → inserts a row (source: 'order' | 'booking' | 'walkin' | 'signup').
 * - Known phone → refreshes the name/email when missing, stamps
 *   lastSeenAt, and returns the existing id.
 *
 * Set `verified` when the caller proved they hold this phone (an OTP check).
 * It only changes name reconciliation - see the branch below.
 *
 * Returns the customerId (null when there isn't enough info).
 *
 * The phone is normalized to E.164 first, which is what makes the
 * (tenantId, phone) unique index mean what it looks like it means. This used
 * to only strip non-digits, so a caller that snapshotted the order's phone
 * one way ("+91 87698 86969") and resolved the customer here another way
 * ("8769886969") could produce two different identities for one person - the
 * order then sat in history that its owner could never load.
 */
export async function ensureCustomerRecord({
  tenantId,
  phone,
  name = null,
  email = null,
  source = "walkin",
  verified = false,
}) {
  if (!tenantId) return null;

  const cleanPhone = normalizePhone(phone);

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
      WHERE "tenantId" = $1 AND phone = ANY($2::text[])
      LIMIT 1
    `,
    [tenantId, phoneLookupValues(phone)],
  );

  if (rows[0]) {
    const existing = rows[0];

    /*
     * Name reconciliation.
     *
     * Default: backfill only when the record was auto-created empty, so a
     * guest order can never silently rename an account the business has
     * curated ("Ramjeet - birthday regular" would not survive one typo).
     *
     * `verified` flips that: the caller proved the caller holds this phone
     * (OTP), so the name they typed is the account holder speaking about
     * themselves. Without it, one person ended up with two names in two
     * places - whatever the business originally typed stayed in the
     * directory forever while every order they placed carried a different
     * name, and the customer could not correct it from their own account.
     */
    const nextName = verified
      ? cleanName || existing.name
      : !existing.name
        ? cleanName
        : existing.name;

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

  const newId = uuid();

  /*
   * The id comes back from RETURNING rather than from the uuid we generated,
   * and that is not cosmetic. Under a concurrent insert of the same brand-new
   * number - two orders from one person a second apart, which is exactly
   * what happens when a family orders together - the DO UPDATE branch runs,
   * refreshes the row the *other* request inserted, and returns its id.
   * Returning our own `newId` there hands back an id that was never
   * persisted, so the order's customerId points at nothing and the insert
   * fails against orders_customerId_fkey. The customer's order is rejected
   * for a reason that has nothing to do with their order.
   */
  const { rows: insertedRows } = await db.query(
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
    [newId, tenantId, cleanPhone, cleanName, cleanEmail, source, now],
  );

  return insertedRows[0]?.id || null;
}
