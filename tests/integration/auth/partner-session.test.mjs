/*
 * The partner portal's cookie session, against a disposable database. See
 * database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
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
const partners = await import("../../../lib/partner/partners.js");
const { signPartnerToken } = await import("../../../app/api/_lib/partner-auth.js");
const { signCustomerToken } = await import("../../../app/api/_lib/customer-auth.js");
const me = await import("../../../app/api/(private)/partner/me/route.js");
const settings = await import("../../../app/api/(private)/partner/settings/route.js");
const session = await import("../../../app/api/(private)/partner/session/route.js");
const login = await import("../../../app/api/(private)/partner/login/route.js");
const { hashLoginPin } = await import("../../../lib/auth/login-pin.js");

const COOKIE = "indocia-partner-session";
let db;
let token;
let account;

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../../migrations", import.meta.url)));
  } finally {
    client.release();
  }
  const registered = await partners.registerPartner({
    name: "Cookie",
    phone: `9${randomInt(100000000, 999999999)}`,
  });
  const approved = await partners.approvePartnerAccount(registered.account.id);
  account = approved.account;
  token = signPartnerToken(account);
  await db.query(`UPDATE partner_accounts SET "loginPinHash" = $1 WHERE id = $2`, [
    hashLoginPin("4321"),
    account.id,
  ]);
});

after(() => db?.end());

const call = (method, headers, body) =>
  new Request("https://example.test/api/partner/x", {
    method,
    headers,
    body: body && JSON.stringify(body),
  });

const ours = { "sec-fetch-site": "same-origin" };
const bearer = (value) => ({ Authorization: `Bearer ${value}` });

test("a stored token is moved into an HttpOnly cookie that signs in", async () => {
  const moved = await session.POST(call("POST", { ...ours, ...bearer(token) }));
  assert.equal(moved.status, 200);

  const set = moved.headers.get("set-cookie");
  assert.match(set, new RegExp(`^${COOKIE}=`));
  assert.match(set, /HttpOnly/i);
  assert.match(set, /SameSite=lax/i);

  const signedIn = await me.GET(call("GET", { cookie: set.split(";")[0] }));
  assert.equal(signedIn.status, 200);
});

test("another site cannot write with the cookie", async () => {
  const cookie = `${COOKIE}=${token}`;
  const response = await settings.PUT(
    call("PUT", { cookie, "sec-fetch-site": "same-site" }, { payoutMethod: "upi" }),
  );
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "forbidden" });
});

test("only a partner token can be moved, and only from our own pages", async () => {
  const customer = signCustomerToken({ id: "c1", tenantId: "t1", phone: "9" }, null);

  assert.equal((await session.POST(call("POST", { ...ours, ...bearer(customer) }))).status, 401);
  assert.equal((await session.POST(call("POST", bearer(token)))).status, 403);
  assert.equal((await me.GET(call("GET", { cookie: `${COOKIE}=${customer}` }))).status, 401);
});

test("sign-in sets the cookie only for our own pages", async () => {
  const body = { phone: account.phone, pin: "4321" };
  const json = { "Content-Type": "application/json" };

  const here = await login.POST(call("POST", { ...json, ...ours }, body));
  assert.equal(here.status, 200);
  assert.match(here.headers.get("set-cookie"), new RegExp(`^${COOKIE}=`));

  const elsewhere = await login.POST(call("POST", { ...json, "sec-fetch-site": "cross-site" }, body));
  assert.equal(elsewhere.status, 200);
  assert.equal(elsewhere.headers.get("set-cookie"), null);
});

test("signing out clears the cookie", async () => {
  const response = await session.DELETE(call("DELETE", ours));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), new RegExp(`^${COOKIE}=;.*Max-Age=0`, "i"));
});
