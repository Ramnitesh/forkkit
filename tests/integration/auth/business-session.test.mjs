/*
 * The dashboard's cookie session, against a disposable database. See
 * database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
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

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const { hashLoginPin } = await import("../../../lib/auth/login-pin.js");
const { signToken } = await import("../../../lib/auth/auth.js");
const { requireAuth, requirePermission } = await import("../../../app/api/_lib/auth.js");
const login = await import("../../../app/api/(private)/business/login/route.js");
const session = await import("../../../app/api/(private)/business/session/route.js");

const COOKIE = "indocia-business-session";
const phone = `+919${randomInt(100000000, 999999999)}`;
let db;
let cookie;

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../../migrations", import.meta.url)));
  } finally {
    client.release();
  }
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Store', 'active')`, [
    tenantId,
  ]);
  await db.query(
    `INSERT INTO users (id, "tenantId", phone, name, role, "loginPinHash")
     VALUES ($1, $2, $3, 'Owner', 'owner', $4)`,
    [`user-${randomUUID()}`, tenantId, phone, hashLoginPin("4321")],
  );
});

after(() => db?.end());

const call = (method, headers, body) =>
  new Request("https://example.test/api/business/x", {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body && JSON.stringify(body),
  });

const ours = { "sec-fetch-site": "same-origin" };
const bearer = (value) => ({ Authorization: `Bearer ${value}` });
const asks = () => ({ ...bearer("cookie"), cookie });

test("sign-in sets an HttpOnly cookie that signs requests in", async () => {
  const response = await login.POST(call("POST", ours, { phone, pin: "4321" }));
  assert.equal(response.status, 200);

  const set = response.headers.get("set-cookie");
  assert.match(set, new RegExp(`^${COOKIE}=`));
  assert.match(set, /HttpOnly/i);
  cookie = set.split(";")[0];

  assert.equal((await requireAuth(call("GET", asks()))).user.role, "owner");
  const write = await requirePermission(call("POST", { ...asks(), ...ours }), "orders", "create");
  assert.equal(write.error, undefined);
});

test("sign-in from another site sets no cookie", async () => {
  const elsewhere = { "sec-fetch-site": "cross-site" };
  const response = await login.POST(call("POST", elsewhere, { phone, pin: "4321" }));
  assert.equal(response.headers.get("set-cookie"), null);
});

test("the cookie alone does nothing, and another site cannot write with it", async () => {
  assert.equal((await requireAuth(call("GET", { cookie }))).error.status, 401);

  const elsewhere = call("POST", { ...asks(), "sec-fetch-site": "same-site" });
  assert.equal((await requirePermission(elsewhere, "orders")).error.status, 403);
  assert.equal((await requireAuth(elsewhere)).error.status, 403);
});

test("only a business token can be moved, from our own pages", async () => {
  const token = signToken({ tenantId: "t1", userId: "u1", role: "owner", aud: "business" });
  const customer = signToken({ tenantId: "t1", customerId: "c1", role: "customer" });
  const post = (headers) => session.POST(call("POST", headers));

  assert.equal((await post({ ...ours, ...bearer(token) })).status, 200);
  assert.equal((await post({ ...ours, ...bearer(customer) })).status, 401);
  assert.equal((await post(bearer(token))).status, 403);
});

test("signing out clears the cookie", async () => {
  const response = await session.DELETE(call("DELETE", ours));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), new RegExp(`^${COOKIE}=;.*Max-Age=0`, "i"));
});
