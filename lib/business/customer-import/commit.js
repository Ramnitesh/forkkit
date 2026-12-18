import { v4 as uuid } from "uuid";

import { phoneLookupValues } from "@/lib/core/phone";
import { inTransaction } from "@/lib/core/transaction.mjs";

import { rowPhone } from "./rows.mjs";

const text = (value) => String(value ?? "").trim();

/**
 * Adds the customers of a reviewed import. A phone the store already has, or one
 * repeated in the file, is skipped, never overwritten. Returns { created, skipped }.
 */
export async function importCustomers(db, { tenantId, rows }) {
  return inTransaction(db, async (client) => {
    const unique = new Map();
    for (const row of rows) {
      const phone = rowPhone(row);
      if (phone && !unique.has(phone)) unique.set(phone, row);
    }

    const lookups = [...unique.keys()].flatMap((phone) => phoneLookupValues(phone));
    const { rows: found } = await client.query(
      `SELECT phone FROM customers WHERE "tenantId" = $1 AND phone = ANY($2::text[])`,
      [tenantId, lookups],
    );
    const taken = new Set(found.map((customer) => customer.phone));

    const now = new Date().toISOString();
    let created = 0;

    for (const [phone, row] of unique) {
      if (phoneLookupValues(phone).some((value) => taken.has(value))) continue;

      await client.query(
        `INSERT INTO customers (id, "tenantId", phone, name, email, source, "createdAt")
         VALUES ($1, $2, $3, $4, $5, 'walkin', $6)`,
        [uuid(), tenantId, phone, text(row.name).slice(0, 200), text(row.email).slice(0, 200) || null, now],
      );
      created += 1;
    }

    return { created, skipped: rows.length - created };
  });
}
