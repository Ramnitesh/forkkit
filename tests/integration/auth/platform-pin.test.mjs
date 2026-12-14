/*
 * Platform administrator PIN sign-in, against a disposable database. See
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
process.env.SUPABASE_URL = "https://test.invalid";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const login = await import("../../../app/api/(private)/platform/login/route.js");

const phone = `+919${randomInt(100000000, 999999999)}`;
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
  await db.query(`INSERT INTO users (id, phone, name, role) VALUES ($1, $2, 'Admin', 'admin')`, [
    `user-${randomUUID()}`,
    phone,
  ]);
});

after(() => db?.end());

const signIn = (body) =>
  login.POST(
    new Request("https://example.test/api/platform/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `test-${randomUUID()}` },
      body: JSON.stringify(body),
    }),
  );

/* Stands in for the OTP provider confirming the phone. */
async function withVerifiedPhone(run) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ phone }), { status: 200 });
  try {
    return await run();
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("an administrator with no PIN cannot sign in with one", async () => {
  assert.equal((await signIn({ phone, pin: "4829" })).status, 401);
});

test("a weak new PIN is refused", async () => {
  assert.equal((await signIn({ phone, accessToken: "t", newPin: "1234" })).status, 400);
});

test("a PIN saved during OTP sign-in then signs in on its own", async () => {
  const saved = await withVerifiedPhone(() =>
    signIn({ phone, accessToken: "t", newPin: "4829" }),
  );
  assert.equal(saved.status, 200);

  const response = await signIn({ phone, pin: "4829" });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /^indocia-platform-session=.*HttpOnly/i);
  const body = await response.json();
  assert.equal(body.user.role, "admin");
  assert.equal(JSON.stringify(body).includes("loginPinHash"), false);
});

test("five wrong PINs lock PIN sign-in, but not OTP", async () => {
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await signIn({ phone, pin: "1112" })).status, 401);
  }
  assert.equal((await signIn({ phone, pin: "4829" })).status, 429);

  const otp = await withVerifiedPhone(() => signIn({ phone, accessToken: "t" }));
  assert.equal(otp.status, 200);
});
