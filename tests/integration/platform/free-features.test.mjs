/*
 * Which features a business may turn on without paying. Runs against a
 * disposable database. See database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const { addFreeFeature } = await import("../../../lib/growth/feature-free.js");
const { getActiveFeatures, grantFeature, revokeFeature, deactivateFeature } = await import("../../../lib/growth/features.js");

let db;
let before_ = [];

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../../migrations", import.meta.url)));
  } finally {
    client.release();
  }
  before_ = (await db.query(`SELECT key, "yearlyPrice", status FROM features`)).rows;
  await db.query(`UPDATE features SET "yearlyPrice" = 0, status = 'available' WHERE key IN ('teams', 'customers', 'membership')`);
  await db.query(`UPDATE features SET "yearlyPrice" = 500, status = 'available' WHERE key = 'invoices'`);
  await db.query(`UPDATE features SET "yearlyPrice" = 0, status = 'hidden' WHERE key = 'inventory'`);
});

/* The catalog is shared with the other test files, so put it back. */
after(async () => {
  for (const row of before_) {
    await db.query(`UPDATE features SET "yearlyPrice" = $2, status = $3 WHERE key = $1`, [row.key, row.yearlyPrice, row.status]);
  }
  await db?.end();
});

async function store() {
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(
    `INSERT INTO tenants (id, slug, name, template, "whatsappNumber")
     VALUES ($1, $1, 'Store', 'restaurant', '+919800000000')`,
    [tenantId],
  );
  return tenantId;
}

const row = async (tenantId, featureKey) =>
  (await db.query(`SELECT * FROM feature_activations WHERE "tenantId" = $1 AND "featureKey" = $2`, [tenantId, featureKey])).rows[0];

test("a free feature turns on at once, at no charge and with no expiry", async () => {
  const tenantId = await store();
  const result = await addFreeFeature({ tenantId, featureKey: "teams" });

  assert.equal(result.ok, true, result.error);
  assert.ok((await getActiveFeatures(tenantId)).includes("teams"));

  const saved = await row(tenantId, "teams");
  assert.equal(saved.status, "active");
  assert.equal(saved.expiresAt, null);
  assert.equal(saved.amount, 0);
  assert.equal(saved.paymentType, "free");

  const again = await addFreeFeature({ tenantId, featureKey: "teams" });
  assert.match(again.error, /already on/);
});

test("paid, hidden, base and unknown features are refused", async () => {
  const tenantId = await store();

  for (const [featureKey, reason] of [
    ["invoices", /paid feature/],
    ["inventory", /not available/],
    ["customerLogin", /always included/],
    ["nothing", /Unknown/],
  ]) {
    const result = await addFreeFeature({ tenantId, featureKey });
    assert.equal(result.ok, false, featureKey);
    assert.match(result.error, reason);
  }

  const { rows } = await db.query(`SELECT 1 FROM feature_activations WHERE "tenantId" = $1`, [tenantId]);
  assert.equal(rows.length, 0);
});

test("a prerequisite has to be on first", async () => {
  const tenantId = await store();

  const early = await addFreeFeature({ tenantId, featureKey: "membership" });
  assert.match(early.error, /to be active first/);

  assert.equal((await addFreeFeature({ tenantId, featureKey: "customers" })).ok, true);
  assert.equal((await addFreeFeature({ tenantId, featureKey: "membership" })).ok, true);
});

test("the owner can add back what they turned off, but not what the platform revoked", async () => {
  const tenantId = await store();

  await addFreeFeature({ tenantId, featureKey: "teams" });
  assert.equal((await deactivateFeature(tenantId, "teams")).ok, true);
  assert.equal((await addFreeFeature({ tenantId, featureKey: "teams" })).ok, true);

  const other = await store();
  await grantFeature({ tenantId: other, featureKey: "teams", isComp: true, adminNote: "test" });
  assert.equal((await revokeFeature({ tenantId: other, featureKey: "teams" })).ok, true);

  const result = await addFreeFeature({ tenantId: other, featureKey: "teams" });
  assert.match(result.error, /turned off by the platform/);
});
