/*
 * The platform team page's actions, and traffic analytics. See
 * database.test.mjs for how to run.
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
process.env.JWT_SECRET ||= "platform-team-test-secret-0123456789abcdef";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const { signToken } = await import("../../../lib/auth/jwt.mjs");
const session = await import("../../../lib/platform/platform-session.mjs");
const { findPlatformAdminLoginUserByPhone } = await import("../../../lib/platform/platform-login.mjs");
const analytics = await import("../../../lib/platform/platform-analytics.js");
const route = await import("../../../app/api/(private)/platform/route.js");

let db;
let owner;
let phones = 9700000000 + Math.floor(Math.random() * 1_000_000) * 100;

before(async () => {
  await ensureSchema();
  db = getDb();
  const client = await db.connect();
  try {
    await applyMigrations(client, fileURLToPath(new URL("../../../migrations", import.meta.url)));
  } finally {
    client.release();
  }
  owner = await admin([]);
});

after(() => db?.end());

const nextPhone = () => `+91${(phones += 1)}`;

/* A signed-in platform admin holding `permissions`. */
async function admin(permissions) {
  const id = `admin-${randomUUID()}`;
  await db.query(
    `INSERT INTO users (id, name, phone, role, "platformPermissions", "isActive")
     VALUES ($1, 'Root', $2, 'admin', $3::jsonb, true)`,
    [id, nextPhone(), JSON.stringify(permissions)],
  );
  const jti = randomUUID();
  await session.createPlatformSessionRecord(db, { userId: id, jti }, Math.floor(Date.now() / 1000) + 3600);
  return { id, token: signToken({ userId: id, role: "admin", aud: "platform", jti }) };
}

async function call(actor, method, body, query = "") {
  const response = await route[method](
    new Request(`https://example.test/api/platform${query}`, {
      method,
      headers: { cookie: `${session.PLATFORM_SESSION_COOKIE}=${actor.token}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  );
  return { status: response.status, ...(await response.json()) };
}

const add = (actor, extra = {}) =>
  call(actor, "POST", { action: "create-platform-user", name: "Meera", phone: nextPhone(), ...extra });
const edit = (actor, userId, extra) => call(actor, "PUT", { action: "update-platform-user", userId, ...extra });
const member = async (id) =>
  (await call(owner, "GET", null, "?action=platform-team")).users.find((user) => user.id === id);

test("a member can be added, listed with their access, and can sign in", async () => {
  const phone = nextPhone();
  const added = await add(owner, { phone, platformPermissions: ["stores"] });

  assert.equal(added.status, 200, added.error);
  const listed = await member(added.user.id);
  assert.deepEqual(listed.platformPermissions, ["stores"]);
  assert.equal(listed.isActive, true);
  assert.equal((await findPlatformAdminLoginUserByPhone(db, phone)).id, added.user.id);
});

test("editing changes access and disabling stops sign-in", async () => {
  const phone = nextPhone();
  const { user } = await add(owner, { phone, platformPermissions: ["stores"] });

  const saved = await edit(owner, user.id, { name: "Meera K", platformPermissions: ["users"], isActive: false });

  assert.equal(saved.status, 200, saved.error);
  const listed = await member(user.id);
  assert.equal(listed.name, "Meera K");
  assert.deepEqual(listed.platformPermissions, ["users"]);
  assert.equal(listed.isActive, false);
  assert.equal(await findPlatformAdminLoginUserByPhone(db, phone), null);
});

test("a phone number belongs to one member", async () => {
  const phone = nextPhone();
  await add(owner, { phone });

  assert.equal((await add(owner, { phone })).status, 409);
});

test("unknown permissions do not turn into full access", async () => {
  assert.equal((await add(owner, { platformPermissions: ["everything"] })).status, 400);
});

test("a team manager cannot hand out more than they have", async () => {
  const manager = await admin(["team"]);

  for (const platformPermissions of [[], ["platform_super_admin"], ["stores"]]) {
    assert.equal((await add(manager, { platformPermissions })).status, 403, JSON.stringify(platformPermissions));
  }
  assert.equal((await add(manager, { platformPermissions: ["team"] })).status, 200);
  assert.equal((await edit(manager, manager.id, { platformPermissions: [] })).status, 403);
  assert.equal((await edit(manager, owner.id, { name: "Taken over" })).status, 403);
});

test("an admin cannot disable themselves, and a store's user cannot be edited as a member", async () => {
  assert.equal((await edit(owner, owner.id, { isActive: false })).status, 400);

  const tenantId = randomUUID();
  await db.query(
    `INSERT INTO tenants (id, slug, name, "whatsappNumber") VALUES ($1, $1, 'Store', '+919800000000')`,
    [tenantId],
  );
  const staffId = randomUUID();
  await db.query(`INSERT INTO users (id, "tenantId", name, role) VALUES ($1, $2, 'Ravi', 'owner')`, [staffId, tenantId]);

  assert.equal((await edit(owner, staffId, { platformPermissions: ["stores"] })).status, 404);
});

test("a page view is recorded with its referrer, and traffic analytics loads", async () => {
  const visitorId = randomUUID();
  await analytics.logTrafficEvent({
    visitorId,
    eventType: "page_view",
    pagePath: "/",
    referrer: "https://www.google.com/search",
  });

  const { rows } = await db.query(`SELECT referrer FROM platform_traffic_events WHERE "visitorId" = $1`, [visitorId]);
  assert.equal(rows[0]?.referrer, "https://www.google.com/search");
  assert.equal((await call(owner, "GET", null, "?action=analytics-traffic")).status, 200);
});

test("only a full-access admin can make or unmake a platform admin", async () => {
  const manager = await admin(["users"]);
  const tenantId = randomUUID();
  await db.query(
    `INSERT INTO tenants (id, slug, name, "whatsappNumber") VALUES ($1, $1, 'Store', '+919800000000')`,
    [tenantId],
  );
  const staffId = randomUUID();
  await db.query(`INSERT INTO users (id, "tenantId", name, role) VALUES ($1, $2, 'Ravi', 'staff')`, [staffId, tenantId]);
  const setRole = (actor, userId, role) => call(actor, "PUT", { action: "update-user-role", userId, role, tenantId });
  const roleOf = async (id) => (await db.query(`SELECT role FROM users WHERE id = $1`, [id])).rows[0].role;

  assert.equal((await setRole(manager, staffId, "admin")).status, 403);
  assert.equal(await roleOf(staffId), "staff");
  assert.equal((await setRole(manager, owner.id, "owner")).status, 403);
  assert.equal(await roleOf(owner.id), "admin");

  assert.equal((await setRole(manager, staffId, "owner")).status, 200);
  assert.equal((await setRole(owner, staffId, "admin")).status, 200);
});

test("the Users section cannot edit or delete a platform admin, only store users", async () => {
  const manager = await admin(["users"]);
  const victim = await admin([]);
  const phone = nextPhone();
  const change = (actor, userId) => call(actor, "PUT", { action: "update-user", userId, name: "New", phone });
  const remove = (actor, userId) => call(actor, "DELETE", { action: "delete-user", userId });

  assert.equal((await change(manager, victim.id)).status, 403);
  assert.equal((await remove(manager, victim.id)).status, 403);
  assert.equal(await findPlatformAdminLoginUserByPhone(db, phone), null);
  assert.ok(await member(victim.id));

  const tenantId = randomUUID();
  await db.query(
    `INSERT INTO tenants (id, slug, name, "whatsappNumber") VALUES ($1, $1, 'Store', '+919800000000')`,
    [tenantId],
  );
  const staffId = randomUUID();
  await db.query(`INSERT INTO users (id, "tenantId", name, role) VALUES ($1, $2, 'Ravi', 'staff')`, [staffId, tenantId]);

  assert.equal((await change(manager, staffId)).status, 200);
  assert.equal((await remove(manager, staffId)).status, 200);
  assert.equal((await remove(owner, victim.id)).status, 200);
});
