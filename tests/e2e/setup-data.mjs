/*
 * Test stores for the browser tests, on top of the demo seed. Run by
 * scripts/testing/e2e.mjs against its throwaway database.
 */
import "../integration/resolve-aliases.mjs";
import { ACCOUNTS } from "./accounts.mjs";

const url = process.env.DATABASE_URL;
if (!url || !new URL(url).pathname.includes("e2e")) {
  throw new Error("Refusing to touch a database without 'e2e' in its name");
}

const { getDb, ensureSchema } = await import("../../lib/core/mongodb.js");
const { grantFeature } = await import("../../lib/growth/features.js");
const { hashLoginPin } = await import("../../lib/auth/login-pin.js");
const { hashPassword } = await import("../../lib/auth/password.mjs");

await ensureSchema();
const db = getDb();

const FEATURES = ["premiumStorefront", "customers", "customerWallet", "coupons", "bookings", "membership", "teams", "inventory", "multiOutlet", "invoices"];

for (const account of Object.values(ACCOUNTS.stores)) {
  const { rows: [store] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [account.slug]);
  for (const featureKey of FEATURES) {
    const granted = await grantFeature({ tenantId: store.id, featureKey, isComp: true, adminNote: "e2e" });
    if (!granted.ok) console.log(`not granted to ${account.slug}: ${featureKey} (${granted.error})`);
  }
  await db.query(`UPDATE users SET "loginPinHash" = $2 WHERE "tenantId" = $1`, [store.id, hashLoginPin(account.pin)]);
}

const { rows: [cafe] } = await db.query(`SELECT id FROM tenants WHERE slug = $1`, [ACCOUNTS.stores.cafe.slug]);
await db.query(
  `INSERT INTO resources (id, "tenantId", name, type, "stockQty", "isActive", "createdAt")
   VALUES ('e2e-table', $1, 'Window Table', 'table', 1, true, $2)`,
  [cafe.id, new Date().toISOString()],
);

const { rowCount } = await db.query(
  `UPDATE users SET phone = $1, "loginPinHash" = $2 WHERE role = 'admin' AND "tenantId" IS NULL`,
  [ACCOUNTS.admin.phone, hashPassword(ACCOUNTS.admin.pin)],
);
if (!rowCount) throw new Error("The seed made no platform administrator");

await db.end();
console.log("test data ready");
