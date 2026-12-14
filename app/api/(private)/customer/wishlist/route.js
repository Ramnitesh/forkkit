import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, jsonValue, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET/PATCH /api/customer/wishlist
 *
 * A thin, tenant-scoped mirror of the client's wishlist. The client stores a
 * list of product ids in localStorage (per store), and merges them into the
 * signed-in account the first time the session is adopted. Writes are debounced
 * from the storefront, and reads are used on merge to reunite a guest with
 * what they saved.
 *
 * The wishlist is intentionally a simple string array of ids: the catalogue
 * page that displays it resolves live prices and stock from the public
 * products endpoint, so no stale pricing can leak through.
 */

function normalizeIds(value) {
  const raw = Array.isArray(value) ? value : [];

  const seen = new Set();

  const out = [];

  for (const id of raw) {
    if (typeof id !== "string" || !id) continue;

    const trimmed = id.trim();

    if (!trimmed || seen.has(trimmed)) continue;

    seen.add(trimmed);

    out.push(trimmed);
  }

  return out;
}

export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { rows } = await db.query(
      `
        SELECT wishlist
        FROM customers
        WHERE id = $1 AND "tenantId" = $2
        LIMIT 1
      `,
      [customer.customerId, customer.tenantId],
    );

    const row = rows[0];

    const ids = normalizeIds(row?.wishlist);

    return json({ ids });
  } catch (e) {
    console.error("Customer wishlist fetch error:", e);

    return err("Failed to load wishlist", 500);
  }
}

export async function PATCH(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const body = await request.json();
    const invalid = refuseBody(privateBodies.wishlist, body);
    if (invalid) return invalid;

    const ids = normalizeIds(body?.ids);

    const { rows } = await db.query(
      `
        UPDATE customers
        SET wishlist = $1
        WHERE id = $2 AND "tenantId" = $3
        RETURNING wishlist
      `,
      [jsonValue(ids), customer.customerId, customer.tenantId],
    );

    return json({ ids: normalizeIds(rows[0]?.wishlist) });
  } catch (e) {
    console.error("Customer wishlist update error:", e);

    return err("Failed to update wishlist", 500);
  }
}
