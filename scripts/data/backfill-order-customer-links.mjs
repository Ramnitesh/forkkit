#!/usr/bin/env node
/**
 * Re-links orders whose `customerId` was never set, and normalizes the phone
 * stored on every order.
 *
 * THE PROBLEM
 * -----------
 * A customer's order history is keyed on a phone number, but only some orders
 * ever carried the link:
 *
 *   orders."customerId"    ← set by ensureCustomerRecord, from some point on
 *   orders.customer->>'phone'  ← the snapshot, always present
 *
 * GET /api/customer/orders reads the first and falls back to the second when
 * it is NULL:
 *
 *   "customerId" = $2 OR ("customerId" IS NULL AND phone matches)
 *
 * So an order with no customerId is only reachable if the snapshot is
 * byte-identical to the phone on the login token. Three separate write paths
 * disagreed on the format - the storefront sent the raw typed string, the
 * business dashboard only trimmed it, and ensureCustomerRecord stripped
 * non-digits - so "+91 87698 86969" and "8769886969" became two different
 * identities and the order belonged to neither from the owner's side.
 *
 * In this database that left 78 of 97 orders with a NULL customerId.
 *
 * WHAT IT DOES
 * ------------
 *   1. Links NULL-customerId orders to the same-tenant customer row whose
 *      normalized phone matches the order's normalized phone.
 *   2. Rewrites `orders.customer->>'phone'` into canonical 10-digit form.
 *
 * Both steps are driven by the same `normalizePhone` the application now
 * uses (lib/core/phone.js), so a number this script links is a number the running
 * app can also match.
 *
 * ROWS IT DELIBERATELY DOES NOT TOUCH
 * -----------------------------------
 * An order that already has a customerId which disagrees with its own phone
 * snapshot is REPORTED and left alone. That is a legitimate state: an
 * operator can pick a customer from the directory and record a different
 * contact number for that one delivery (see the "Ramjeet" rows - linked to
 * 8888888881, snapshot 9650172140). Re-pointing those would move an order
 * between two real people on the strength of a guess. Review them by hand.
 *
 * The same reasoning applies to an order whose phone matches no customer at
 * all - that is a genuine guest order and needs no link.
 *
 * IDEMPOTENT
 * ----------
 * Re-running finds nothing left to do. `customerId` is only ever filled in,
 * never cleared, and the phone rewrite is a fixed point (normalizing an
 * already-normalized number is a no-op).
 *
 * USAGE
 *   node --env-file=.env scripts/data/backfill-order-customer-links.mjs
 *   node --env-file=.env scripts/data/backfill-order-customer-links.mjs --tenant <slug>
 *   node --env-file=.env scripts/data/backfill-order-customer-links.mjs --apply
 *
 *   --tenant SLUG   scope to one tenant (default: every tenant)
 *   --apply         perform the writes; without it this only reports
 *
 * Dry run is the default and prints exactly what --apply would do.
 */

import { normalizePhone } from "../../lib/core/phone.js";

const argv = process.argv.slice(2);

const hasFlag = (name) => argv.includes(`--${name}`);

const flagValue = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);

  return i === -1 ? fallback : argv[i + 1];
};

const APPLY = hasFlag("apply");
const TENANT_SLUG = flagValue("tenant", null);

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

const tenants = TENANT_SLUG
  ? (
      await pool.query(
        `SELECT id, name, slug FROM tenants WHERE slug = $1 LIMIT 1`,
        [TENANT_SLUG],
      )
    ).rows
  : (await pool.query(`SELECT id, name, slug FROM tenants ORDER BY name`))
      .rows;

if (!tenants.length) {
  console.error(
    TENANT_SLUG ? `No tenant with slug "${TENANT_SLUG}".` : "No tenants found.",
  );

  process.exit(1);
}

console.log(
  `${APPLY ? "APPLYING" : "DRY RUN"} - ${tenants.length} tenant(s)${
    TENANT_SLUG ? ` (${TENANT_SLUG})` : ""
  }\n`,
);

/*
 * Mirror of ensureCustomerRecord's normalization: digits only, then the
 * country-code / trunk-prefix repairs lib/core/phone.js performs.
 *
 * Customers are matched through this same function in JS rather than in SQL
 * so the script and the application can never disagree about what a phone
 * number is - a divergence here would silently create links the running app
 * cannot reproduce.
 */
const digits = (value) => String(value ?? "").replace(/\D/g, "");

let linked = 0;
let phonesRewritten = 0;
let untouchedPhone = 0;
const conflicts = [];
const guests = [];

for (const tenant of tenants) {
  const { rows: orders } = await pool.query(
    `
      SELECT id, "customerId", customer, "createdAt"
      FROM orders
      WHERE "tenantId" = $1
      ORDER BY "createdAt" DESC
    `,
    [tenant.id],
  );

  if (!orders.length) continue;

  const { rows: customers } = await pool.query(
    `SELECT id, phone, name FROM customers WHERE "tenantId" = $1`,
    [tenant.id],
  );

  const byPhone = new Map();

  for (const c of customers) {
    const key = normalizePhone(c.phone);

    /* A directory row we cannot read is skipped rather than guessed at. */
    if (key) byPhone.set(key, c);
  }

  let tenantLinked = 0;

  for (const order of orders) {
    const rawPhone = order.customer?.phone ?? "";
    const orderPhone = normalizePhone(rawPhone);

    /* --- 1. normalize the stored snapshot ------------------------------ */

    if (orderPhone && orderPhone !== rawPhone) {
      phonesRewritten += 1;

      if (APPLY) {
        await pool.query(
          `
            UPDATE orders
            SET customer = jsonb_set(customer, '{phone}', to_jsonb($2::text))
            WHERE id = $1 AND "tenantId" = $3
          `,
          [order.id, orderPhone, tenant.id],
        );
      }
    }

    /* --- 2. link an order that has no customerId ----------------------- */

    if (order.customerId) {
      /* Report the disagreement case; never rewrite it. */
      if (orderPhone) {
        const linkedTo = byPhone.get(orderPhone);

        if (!linkedTo || linkedTo.id !== order.customerId) {
          conflicts.push({
            tenant: tenant.slug,
            orderId: order.id,
            createdAt: order.createdAt,
            linkedCustomerId: order.customerId,
            snapshotPhone: rawPhone,
          });
        }
      }

      continue;
    }

    if (!orderPhone) {
      untouchedPhone += 1;

      continue;
    }

    const match = byPhone.get(orderPhone);

    if (!match) {
      /* A genuine guest order - no account existed for this number. */
      guests.push({
        tenant: tenant.slug,
        orderId: order.id,
        createdAt: order.createdAt,
        phone: orderPhone,
      });

      continue;
    }

    linked += 1;
    tenantLinked += 1;

    if (APPLY) {
      await pool.query(
        `
          UPDATE orders
          SET "customerId" = $2
          WHERE id = $1 AND "tenantId" = $3 AND "customerId" IS NULL
        `,
        [order.id, match.id, tenant.id],
      );
    }
  }

  if (tenantLinked) {
    console.log(
      `  ${tenant.slug.padEnd(22)} ${String(tenantLinked).padStart(4)} order(s) linked`,
    );
  }
}

console.log(
  `\n${APPLY ? "Applied" : "Would apply"}:` +
    `\n  orders linked to a customer   ${linked}` +
    `\n  phone snapshots rewritten    ${phonesRewritten}`,
);

/*
 * Reported, never acted on. Both lists are the cases where this script is
 * guessing, and a guess here moves an order between two real people.
 */
console.log(`\nLeft alone for manual review:`);
console.log(`  orders with no usable phone  ${untouchedPhone}`);

if (conflicts.length) {
  console.log(
    `  customerId vs phone mismatch  ${conflicts.length}` +
      `\n    (linked to a different customer than the snapshot names - ` +
      `usually an operator picking a customer from the directory and ` +
      `recording a different contact number)`,
  );

  for (const c of conflicts.slice(0, 20)) {
    console.log(
      `      ${c.tenant.padEnd(22)} ${c.orderId.slice(0, 8)}  ` +
        `${c.createdAt?.slice(0, 10) ?? ""}  linked=${c.linkedCustomerId.slice(0, 8)}  ` +
        `phone=${c.snapshotPhone}`,
    );
  }

  if (conflicts.length > 20) {
    console.log(`      … and ${conflicts.length - 20} more`);
  }
}

if (guests.length) {
  console.log(
    `  genuine guest orders           ${guests.length}` +
      `\n    (phone matches no customer at that store - nothing to link)`,
  );
}

if (!APPLY && (linked || phonesRewritten)) {
  console.log(`\nNothing was written. Re-run with --apply to make these changes.`);
}

await pool.end();
