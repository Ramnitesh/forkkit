/*
 * Who may create or look up a Cashfree order. Cashfree is never called. Runs
 * against a disposable database; see database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;
/* Placeholders so the OTP client can be constructed. Nothing is ever sent. */
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
/* Unset, so an allowed caller gets "not configured" instead of reaching Cashfree. */
process.env.CASHFREE_CLIENT_ID = "";
process.env.CASHFREE_CLIENT_SECRET = "";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { signToken } = await import("../../../lib/auth/auth.js");
const orders = await import("../../../app/api/(private)/cashfree/orders/route.js");

const tenantId = `tenant-${randomUUID()}`;
let db;

before(async () => {
  await ensureSchema();
  db = getDb();
  await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Store', 'active')`, [
    tenantId,
  ]);
});

after(() => db?.end());

const token = (role) =>
  signToken({ userId: `user-${randomUUID()}`, tenantId, role, aud: "business" });

const statuses = async (headers) => {
  const post = new Request("https://example.test/api/cashfree/orders", {
    method: "POST",
    headers,
    body: JSON.stringify({ orderAmount: 1 }),
  });
  const get = new Request("https://example.test/api/cashfree/orders?orderId=x", { headers });
  return [(await orders.POST(post)).status, (await orders.GET(get)).status];
};

const as = (value) => ({ Authorization: `Bearer ${value}` });

test("payment orders need a signed-in owner", async () => {
  assert.deepEqual(await statuses({}), [401, 401]);
  assert.deepEqual(await statuses(as(token("staff"))), [403, 403]);
  assert.deepEqual(await statuses(as(token("manager"))), [403, 403]);
  assert.deepEqual(await statuses(as(token("customer"))), [401, 401]);
  assert.deepEqual(await statuses(as(token("owner"))), [503, 503]);
});
