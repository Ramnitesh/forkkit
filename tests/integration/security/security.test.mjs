/*
 * Who can reach what: token audiences, suspended stores, staff permissions,
 * one store's records from another, and the payment webhook's signature.
 * Runs against a disposable database. See database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;
process.env.JWT_SECRET ||= `test-${randomUUID()}-${randomUUID()}`;
const WEBHOOK_SECRET = "test-webhook-secret";
process.env.CASHFREE_WEBHOOK_SECRET = WEBHOOK_SECRET;
/* Placeholders so the OTP client can be constructed. Nothing is ever sent. */
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const { signToken } = await import("../../../lib/auth/jwt.mjs");
const { requireAuth, requirePermission, requireModule } = await import("../../../app/api/_lib/auth.js");
const orderRoute = await import("../../../app/api/(private)/business/orders/[id]/route.js");
const productRoute = await import("../../../app/api/(private)/business/products/[id]/route.js");
const webhook = await import("../../../app/api/(public)/cashfree/webhook/route.js");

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

async function store(status = "active") {
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Store', $2)`, [tenantId, status]);
  return tenantId;
}

async function order(tenantId) {
  const id = `order-${randomUUID()}`;
  await db.query(
    `INSERT INTO orders (id, "tenantId", status, total, "paymentStatus", "paymentReference")
     VALUES ($1, $2, 'placed', 100, 'pending', $1)`,
    [id, tenantId],
  );
  return id;
}

const orderRow = async (id) => (await db.query(`SELECT * FROM orders WHERE id = $1`, [id])).rows[0];

const claims = (tenantId, extra = {}) => ({ userId: `user-${randomUUID()}`, tenantId, role: "owner", aud: "business", ...extra });
const owner = (tenantId) => signToken(claims(tenantId));

const call = (token, method = "GET", body) =>
  new Request("https://example.test", {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const params = (id) => ({ params: Promise.resolve({ id }) });

test("business APIs accept only a live business token", async (t) => {
  const tenantId = await store();
  assert.equal((await requireAuth(call(owner(tenantId)))).error, undefined);

  const expired = signToken(claims(tenantId), 1);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const [head, , signature] = owner(tenantId).split(".");
  const forged = `${head}.${Buffer.from(JSON.stringify(claims(await store()))).toString("base64url")}.${signature}`;

  const refused = {
    "no token": null,
    expired,
    "edited after signing": forged,
    "platform audience": signToken(claims(tenantId, { aud: "platform", role: "admin" })),
    "platform admin role": signToken(claims(tenantId, { role: "admin" })),
    customer: signToken(claims(tenantId, { role: "customer" })),
    partner: signToken(claims(tenantId, { role: "partner" })),
    "no store": signToken(claims(undefined)),
  };
  for (const [name, token] of Object.entries(refused)) {
    await t.test(name, async () => {
      assert.equal((await requireAuth(call(token))).error?.status, 401);
    });
  }
});

test("a suspended store is refused even with a valid token", async () => {
  const token = owner(await store("suspended"));
  for (const check of [requireAuth(call(token)), requirePermission(call(token), "orders")]) {
    const { error } = await check;
    assert.equal(error.status, 403);
    assert.equal((await error.json()).error, "tenant_suspended");
  }
});

test("staff can do only what they were granted", async () => {
  const tenantId = await store();
  const staff = signToken(claims(tenantId, { role: "staff", permissions: ["orders:read"] }));

  assert.equal((await requirePermission(call(staff), "orders", "read")).error, undefined);
  assert.equal((await requirePermission(call(staff), "orders", "delete")).error.status, 403);
  assert.equal((await requirePermission(call(staff), "products", "read")).error.status, 403);
  assert.equal((await requireAuth(call(staff), ["owner", "manager"])).error.status, 403);
});

test("a feature the store does not have stays closed, even to its owner", async () => {
  const result = await requireModule(call(owner(await store())), "inventory", "products");
  assert.equal(result.error.status, 403);
  assert.equal(result.upgradeRequired, "inventory");
});

test("one store cannot read, change or delete another store's order", async () => {
  const theirs = await store();
  const orderId = await order(theirs);
  const intruder = owner(await store());
  const before = await orderRow(orderId);

  assert.equal((await orderRoute.GET(call(intruder), params(orderId))).status, 404);
  assert.equal((await orderRoute.PATCH(call(intruder, "PATCH", { status: "cancelled" }), params(orderId))).status, 404);
  assert.equal((await orderRoute.DELETE(call(intruder, "DELETE"), params(orderId))).status, 404);
  assert.deepEqual(await orderRow(orderId), before);

  assert.equal((await orderRoute.GET(call(owner(theirs)), params(orderId))).status, 200);
});

test("one store cannot change or delete another store's product", async () => {
  const theirs = await store();
  const productId = `product-${randomUUID()}`;
  await db.query(`INSERT INTO products (id, "tenantId", name, price) VALUES ($1, $2, 'Bun', 10)`, [productId, theirs]);
  const intruder = owner(await store());

  assert.equal((await productRoute.PUT(call(intruder, "PUT", { name: "Taken", price: 1 }), params(productId))).status, 404);
  await productRoute.DELETE(call(intruder, "DELETE"), params(productId));

  const { rows } = await db.query(`SELECT name, price FROM products WHERE id = $1`, [productId]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, "Bun");
});

const event = (orderId) =>
  JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: orderId, order_amount: 100 } } });

const deliver = (body, headers) =>
  webhook.POST(new Request("https://example.test", { method: "POST", headers, body }));

const sign = (body) => createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex");

test("the payment webhook refuses a missing or wrong signature", async () => {
  const orderId = await order(await store());
  const body = event(orderId);

  assert.equal((await deliver(body, {})).status, 401);
  assert.equal((await deliver(body, { "x-webhook-signature": sign(`${body} `) })).status, 401);
  assert.equal((await orderRow(orderId)).paymentStatus, "pending");
});

test("a signed payment webhook settles the order once", async () => {
  const orderId = await order(await store());
  const body = event(orderId);
  const headers = { "x-webhook-signature": sign(body) };

  assert.equal((await deliver(body, headers)).status, 200);
  const paid = await orderRow(orderId);
  assert.equal(paid.paymentStatus, "paid");

  assert.equal((await deliver(body, headers)).status, 200);
  assert.deepEqual(await orderRow(orderId), paid);
});

/*
 * Cashfree signs `timestamp + body` and sends it base64 encoded. The route
 * signs the body alone in hex, so with a secret set it would refuse every real
 * delivery. Changing it changes what the endpoint accepts: see pending work.
 */
test("a webhook signed the way Cashfree documents is accepted", { todo: true }, async () => {
  const orderId = await order(await store());
  const body = event(orderId);
  const timestamp = String(Date.now());
  const signature = createHmac("sha256", WEBHOOK_SECRET).update(timestamp + body).digest("base64");

  const response = await deliver(body, { "x-webhook-signature": signature, "x-webhook-timestamp": timestamp });
  assert.equal(response.status, 200);
});
