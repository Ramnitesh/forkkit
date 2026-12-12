/*
 * Calls the public route handlers against a disposable database. Each limit is
 * used up first, so a limited request stops before it can send an SMS or write
 * anything. See database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import "./resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;
/* Placeholders so the OTP client can be constructed. Nothing is ever sent. */
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

const { getDb, ensureSchema } = await import("../../lib/mongodb.js");
const { applyMigrations } = await import("../../lib/migration-runner.mjs");
const { checkPublicLimit, PUBLIC_LIMITS } = await import("../../lib/public-rate-limit.mjs");

let db;

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../migrations", import.meta.url)));
  } finally {
    client.release();
  }
});

after(() => db?.end());

/* A different address for every case, so cases do not share counters. */
const address = () => `test-${randomUUID()}`;

const post = (ip, body) =>
  new Request("https://example.test", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });

async function useUp(action, ip, scope) {
  for (let i = 0; i < PUBLIC_LIMITS[action].ipLimit; i += 1) {
    await checkPublicLimit({ db, request: post(ip, {}), action, scope });
  }
}

const phone = "+919800000001";
const routes = [
  ["auth/otp/request", "otp-request", { phone }],
  ["customer/auth/otp/request", "otp-request", { phone, tenantSlug: "none" }, "none"],
  ["auth/otp/verify", "otp-verify", { phone, code: "000000" }],
  ["customer/auth/otp/verify", "otp-verify", { phone, code: "000000", tenantSlug: "none" }],
  ["signup", "signup", {}],
  ["signup/phone", "signup", {}],
  ["checkout", "checkout", { tenantSlug: "none" }, "none"],
  ["booking", "booking", { tenantSlug: "none" }, "none"],
];

for (const [path, action, body, scope] of routes) {
  test(`POST /api/${path} answers 429 once the limit is used up`, async () => {
    const { POST } = await import(`../../app/api/(public)/${path}/route.js`);
    const ip = address();
    /* Only checkout and booking count each store separately. */
    await useUp(action, ip, action === "checkout" || action === "booking" ? scope : undefined);

    const response = await POST(post(ip, body));

    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get("Retry-After")) > 0);
    assert.deepEqual(await response.json(), { error: "Too many requests. Try again later." });
  });
}

test("a request within the limit reaches the route", async () => {
  const { POST } = await import("../../app/api/(public)/checkout/route.js");
  const response = await POST(
    post(address(), { tenantSlug: "none", customer: { phone }, items: [{ id: "x", qty: 1 }] }),
  );
  assert.equal(response.status, 404);
});

test("no request gets through when the limit cannot be checked", async () => {
  const { POST } = await import("../../app/api/(public)/checkout/route.js");
  await db.query(`ALTER TABLE auth_rate_limits ADD CONSTRAINT test_break CHECK (false) NOT VALID`);
  try {
    const response = await POST(post(address(), { tenantSlug: "none" }));
    assert.equal(response.status, 503);
  } finally {
    await db.query(`ALTER TABLE auth_rate_limits DROP CONSTRAINT test_break`);
  }
});

const unreadable = { "not JSON": "{oops", empty: "", null: "null" };

for (const path of ["booking", "signup", "signup/phone", "checkout", "customer/coupons/validate"]) {
  test(`POST /api/${path} answers 400 to a body it cannot read`, async () => {
    const { POST } = await import(`../../app/api/(public)/${path}/route.js`);
    for (const [name, body] of Object.entries(unreadable)) {
      const response = await POST(
        new Request("https://example.test", { method: "POST", headers: { "x-forwarded-for": address() }, body }),
      );
      assert.equal(response.status, 400, name);
      assert.deepEqual(await response.json(), { error: "Invalid request body" }, name);
    }
  });
}

test("POST /api/checkout answers 400 to an empty item", async () => {
  const { POST } = await import("../../app/api/(public)/checkout/route.js");
  const response = await POST(post(address(), { tenantSlug: "none", items: [null], customer: { phone } }));

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "missing required fields" });
});
