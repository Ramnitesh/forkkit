/*
 * The storefront's cookie session, against a disposable database. See
 * database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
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
const { requireCustomer, signCustomerToken } = await import("../../../app/api/_lib/customer-auth.js");
const { signToken } = await import("../../../lib/auth/auth.js");
const session = await import("../../../app/api/(private)/customer/session/route.js");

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

const COOKIE = "indocia-customer-session-shop";
const token = signCustomerToken(
  { id: "c1", tenantId: "t1", phone: "9800000001" },
  { slug: "shop", name: "Shop" },
);
const ours = { "sec-fetch-site": "same-origin" };
const shop = { "X-Store-Slug": "shop" };
const bearer = (value) => ({ Authorization: `Bearer ${value}` });

const call = (method, headers) =>
  new Request("https://example.test/api/customer/x", { method, headers });

test("a stored token is moved into that store's cookie", async () => {
  const moved = await session.POST(call("POST", { ...ours, ...shop, ...bearer(token) }));
  assert.equal(moved.status, 200);

  const set = moved.headers.get("set-cookie");
  assert.match(set, new RegExp(`^${COOKIE}=`));
  assert.match(set, /HttpOnly/i);

  const cookie = set.split(";")[0];
  const signedIn = await requireCustomer(call("GET", { ...shop, cookie }));
  assert.equal(signedIn.customer.customerId, "c1");
});

test("the cookie is read only for the store the request names", async () => {
  const cookie = `${COOKIE}=${token}`;

  for (const headers of [{ cookie }, { cookie, "X-Store-Slug": "other" }]) {
    const found = await requireCustomer(call("GET", headers));
    assert.equal(found.error.status, 401);
  }
});

test("another site cannot write with the cookie", async () => {
  const cookie = `${COOKIE}=${token}`;
  const found = await requireCustomer(
    call("POST", { ...shop, cookie, "sec-fetch-site": "same-site" }),
  );
  assert.equal(found.error.status, 403);
});

test("only this store's customer token can be moved, from our own pages", async () => {
  const business = signToken({ tenantId: "t1", userId: "u1", role: "owner" });
  const post = (headers) => session.POST(call("POST", headers));

  assert.equal((await post({ ...ours, ...shop, ...bearer(business) })).status, 401);
  assert.equal(
    (await post({ ...ours, "X-Store-Slug": "other", ...bearer(token) })).status,
    401,
  );
  assert.equal((await post({ ...shop, ...bearer(token) })).status, 403);
});

test("signing out clears that store's cookie", async () => {
  const response = await session.DELETE(call("DELETE", { ...ours, ...shop }));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), new RegExp(`^${COOKIE}=;.*Max-Age=0`, "i"));
});
