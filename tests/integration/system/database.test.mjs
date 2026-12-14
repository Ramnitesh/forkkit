/*
 * Runs against a real, disposable PostgreSQL database. It creates tables and
 * rows, so it refuses any database whose name does not contain "test".
 *
 *   createdb indocia_test
 *   TEST_DATABASE_URL=postgres://localhost/indocia_test npm run test:integration
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const { persistPhoneSignup } = await import("../../../lib/signup/phone-persistence.mjs");
const sessions = await import("../../../lib/platform/platform-session.mjs");
const { checkPublicLimit, PUBLIC_LIMITS } = await import("../../../lib/core/public-rate-limit.mjs");
const { applyWalletTransaction } = await import("../../../lib/growth/wallet.js");

const run = randomUUID().slice(0, 8);
let db;

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../../migrations", import.meta.url)));
  } finally {
    client.release();
  }
});

after(() => db?.end());

const count = async (table, id) =>
  Number((await db.query(`SELECT count(*) FROM ${table} WHERE id = $1`, [id])).rows[0].count);

function signup(suffix, seedResources = async () => {}) {
  const tenantId = `tenant-${run}-${suffix}`;
  const userId = `user-${run}-${suffix}`;
  const tenantValues = Array(25).fill(null);
  tenantValues.splice(0, 3, tenantId, `slug-${run}-${suffix}`, "Test store");
  const userValues = [userId, tenantId, null, null, null, "Owner", "owner", null];
  return {
    tenantId,
    userId,
    done: persistPhoneSignup({ pool: db, tenantValues, userValues, seedResources }),
  };
}

test("signup saves the tenant and owner together", async () => {
  const { tenantId, userId, done } = signup("ok");
  await done;
  assert.equal(await count("tenants", tenantId), 1);
  assert.equal(await count("users", userId), 1);
});

test("a failed signup leaves no tenant behind", async () => {
  const { tenantId, userId, done } = signup("fail", async () => {
    throw new Error("seeding failed");
  });
  await assert.rejects(done, /seeding failed/);
  assert.equal(await count("tenants", tenantId), 0);
  assert.equal(await count("users", userId), 0);
});

test("a revoked or expired platform session is not active", async () => {
  const userId = `admin-${run}`;
  await db.query(`INSERT INTO users (id, role) VALUES ($1, 'admin')`, [userId]);
  const inAnHour = Math.floor(Date.now() / 1000) + 3600;
  const live = { jti: randomUUID(), userId };
  const expired = { jti: randomUUID(), userId };

  await sessions.createPlatformSessionRecord(db, live, inAnHour);
  await sessions.createPlatformSessionRecord(db, expired, inAnHour - 7200);
  assert.equal(await sessions.isPlatformSessionActive(db, live), true);
  assert.equal(await sessions.isPlatformSessionActive(db, expired), false);

  assert.equal(await sessions.revokePlatformSession(db, live), true);
  assert.equal(await sessions.isPlatformSessionActive(db, live), false);
});

test("parallel requests cannot pass a rate limit", async () => {
  const subject = `+91-${run}`;
  const request = new Request("https://example.test");
  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      checkPublicLimit({ db, request, action: "otp-request", subject }),
    ),
  );
  assert.equal(
    results.filter((result) => result.allowed).length,
    PUBLIC_LIMITS["otp-request"].subjectLimit,
  );
});

test("parallel wallet debits cannot overdraw", async () => {
  const tenantId = `tenant-${run}-wallet`;
  const customerId = `customer-${run}`;
  await db.query(`INSERT INTO tenants (id, slug, name) VALUES ($1, $1, 'Wallet')`, [tenantId]);
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "walletBalance", "createdAt")
     VALUES ($1, $2, '+919800000000', 100, $3)`,
    [customerId, tenantId, new Date().toISOString()],
  );

  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      applyWalletTransaction({ tenantId, customerId, type: "debit", amount: 30 }),
    ),
  );
  assert.equal(results.filter((result) => result.ok).length, 3);

  const { rows } = await db.query(
    `SELECT "walletBalance",
            (SELECT count(*) FROM wallet_transactions WHERE "customerId" = $1) AS entries
     FROM customers WHERE id = $1`,
    [customerId],
  );
  assert.equal(Number(rows[0].walletBalance), 10);
  assert.equal(Number(rows[0].entries), 3);
});

async function walletCustomer(suffix) {
  const tenantId = `tenant-${run}-${suffix}`;
  const customerId = `customer-${run}-${suffix}`;
  await db.query(`INSERT INTO tenants (id, slug, name) VALUES ($1, $1, 'Wallet')`, [tenantId]);
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "walletBalance", "createdAt")
     VALUES ($1, $2, '+919800000000', 100, $3)`,
    [customerId, tenantId, new Date().toISOString()],
  );
  const balance = async () =>
    Number((await db.query(`SELECT "walletBalance" FROM customers WHERE id = $1`, [customerId])).rows[0].walletBalance);
  return { tenantId, customerId, balance };
}

for (const [label, passedDb] of [["no database", () => null], ["the pool", () => db]]) {
  test(`a failed ledger entry leaves the balance unchanged, given ${label}`, async () => {
    const { tenantId, customerId, balance } = await walletCustomer(`ledger-${label.length}`);
    await db.query(`ALTER TABLE wallet_transactions ADD CONSTRAINT test_reject CHECK (reason IS DISTINCT FROM 'reject') NOT VALID`);
    try {
      await assert.rejects(
        applyWalletTransaction({ tenantId, customerId, type: "debit", amount: 30, reason: "reject", db: passedDb() }),
        /test_reject/,
      );
    } finally {
      await db.query(`ALTER TABLE wallet_transactions DROP CONSTRAINT test_reject`);
    }
    assert.equal(await balance(), 100);
  });
}

test("a caller's transaction still decides whether the debit is kept", async () => {
  const { tenantId, customerId, balance } = await walletCustomer("outer");
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await applyWalletTransaction({ tenantId, customerId, type: "debit", amount: 30, db: client });
    assert.equal(result.balance, 70);
    await client.query("ROLLBACK");
  } finally {
    client.release();
  }
  assert.equal(await balance(), 100);
});
