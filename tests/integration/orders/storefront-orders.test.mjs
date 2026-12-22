/*
 * Checkout and booking: what an order charges, and that a failure part way
 * leaves nothing charged. Runs against a disposable database. See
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
process.env.JWT_SECRET ||= `test-${randomUUID()}-${randomUUID()}`;
/* Placeholders so the OTP client can be constructed. Nothing is ever sent. */
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const { grantFeature } = await import("../../../lib/growth/features.js");
const { signToken } = await import("../../../lib/auth/jwt.mjs");
const coupons = await import("../../../lib/growth/coupons.js");
const checkout = await import("../../../app/api/(public)/checkout/route.js");
const booking = await import("../../../app/api/(public)/booking/route.js");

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

const one = async (sql, params) => (await db.query(sql, params)).rows[0];
let phones = 9800000100;

/* A store with a wallet, and a signed-in customer holding money and points. */
async function shop(template) {
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(
    `INSERT INTO tenants (id, slug, name, template, "whatsappNumber", "pointValue")
     VALUES ($1, $1, 'Store', $2, '+919800000000', 1)`,
    [tenantId, template],
  );
  for (const featureKey of ["customers", "customerWallet", "bookings"]) {
    const granted = await grantFeature({ tenantId, featureKey, isComp: true, adminNote: "test" });
    assert.equal(granted.ok, true, `${featureKey}: ${granted.error}`);
  }

  const customerId = `customer-${randomUUID()}`;
  const phone = `+91${(phones += 1)}`;
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, "walletBalance", points, "createdAt")
     VALUES ($1, $2, $3, 'Asha', 500, 50, $4)`,
    [customerId, tenantId, phone, new Date().toISOString()],
  );

  const productId = `product-${randomUUID()}`;
  await db.query(
    `INSERT INTO products (id, "tenantId", name, price, "stockQty") VALUES ($1, $2, 'Bun', 100, 5)`,
    [productId, tenantId],
  );

  const serviceId = `service-${randomUUID()}`;
  await db.query(
    `INSERT INTO products (id, "tenantId", name, price) VALUES ($1, $2, 'Haircut', 300)`,
    [serviceId, tenantId],
  );

  const token = signToken({ role: "customer", customerId, phone, tenantId });
  return { tenantId, customerId, productId, serviceId, phone, token };
}

const request = (body, token) =>
  new Request("https://example.test", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `test-${randomUUID()}`,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

const buy = (store, extra = {}) =>
  checkout.POST(
    request(
      {
        tenantSlug: store.tenantId,
        customer: { phone: store.phone, name: "Asha" },
        items: [{ productId: store.productId, name: "Bun", qty: 2, unitPrice: 100 }],
        ...extra,
      },
      store.token,
    ),
  );

const book = (store, extra = {}) =>
  booking.POST(
    request(
      {
        tenantSlug: store.tenantId,
        customer: { phone: store.phone, name: "Asha" },
        scheduledAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        service: { id: store.serviceId, name: "Haircut", price: 300 },
        bookingType: "appointment",
        ...extra,
      },
      store.token,
    ),
  );

async function holdings(store) {
  const customer = await one(`SELECT "walletBalance", points FROM customers WHERE id = $1`, [store.customerId]);
  const count = async (table) =>
    Number((await one(`SELECT count(*)::int AS n FROM ${table} WHERE "tenantId" = $1`, [store.tenantId])).n);
  return {
    wallet: Number(customer.walletBalance),
    points: Number(customer.points),
    ledger: await count("wallet_transactions"),
    orders: await count("orders"),
    bookings: await count("bookings"),
    stock: Number((await one(`SELECT "stockQty" FROM products WHERE id = $1`, [store.productId])).stockQty),
  };
}

const untouched = { wallet: 500, points: 50, ledger: 0, orders: 0, bookings: 0, stock: 5 };

/* Makes saving this one store's order fail, as a database error would. */
async function whileOrdersFail(store, action) {
  const name = `test_break_${randomUUID().replaceAll("-", "")}`;
  await db.query(`ALTER TABLE orders ADD CONSTRAINT ${name} CHECK ("tenantId" <> '${store.tenantId}') NOT VALID`);
  try {
    /* A route may throw or answer 500: either way the order failed. */
    return await action().then((response) => response.status, () => 500);
  } finally {
    await db.query(`ALTER TABLE orders DROP CONSTRAINT ${name}`);
  }
}

test("checkout takes points, wallet and stock for the order it saves", async () => {
  const store = await shop("retail");
  const response = await buy(store, { walletApplied: 100, pointsRedeemed: 20 });
  const body = await response.json();

  assert.equal(response.status, 200, body.error);
  assert.equal(body.total, 200);
  assert.equal(body.walletApplied, 100);
  assert.equal(body.pointsRedeemed, 20);
  assert.equal(body.amountDue, 80);
  assert.equal(body.walletBalanceAfter, 400);
  assert.deepEqual(await holdings(store), { wallet: 400, points: 30, ledger: 1, orders: 1, bookings: 0, stock: 3 });
});

test("checkout refuses more points or wallet money than the customer has, and takes nothing", async () => {
  const points = await shop("retail");
  assert.equal((await buy(points, { pointsRedeemed: 60 })).status, 400);
  assert.deepEqual(await holdings(points), untouched);

  const wallet = await shop("retail");
  await db.query(`UPDATE customers SET "walletBalance" = 10 WHERE id = $1`, [wallet.customerId]);
  const response = await buy(wallet, { walletApplied: 100, pointsRedeemed: 20 });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Insufficient wallet balance" });
  assert.deepEqual(await holdings(wallet), { ...untouched, wallet: 10 });
});

test("a checkout whose order cannot be saved charges nothing", async () => {
  const store = await shop("retail");
  const status = await whileOrdersFail(store, () => buy(store, { walletApplied: 100, pointsRedeemed: 20 }));

  assert.equal(status, 500);
  assert.deepEqual(await holdings(store), untouched);
});

test("booking takes wallet money for the booking it saves", async () => {
  const store = await shop("salon");
  const response = await book(store, { walletApplied: 100 });
  const body = await response.json();

  assert.equal(response.status, 200, body.error);
  assert.deepEqual(await holdings(store), { ...untouched, wallet: 400, ledger: 1, orders: 1, bookings: 1 });
});

test("a booking whose order cannot be saved charges nothing and holds no slot", async () => {
  const store = await shop("salon");
  const status = await whileOrdersFail(store, () => book(store, { walletApplied: 100 }));

  assert.equal(status, 500);
  assert.deepEqual(await holdings(store), untouched);
});

/* Binds a coupon to the store's customer, which puts a 20 bonus in their wallet. */
async function giveBonus(store) {
  const granted = await grantFeature({ tenantId: store.tenantId, featureKey: "coupons", isComp: true, adminNote: "test" });
  assert.equal(granted.ok, true, granted.error);
  await coupons.saveProgram(store.tenantId, {
    isActive: true,
    sharerRewardAmount: 50,
    redeemerRewardAmount: 20,
    minOrderValue: 0,
  });
  const sharerId = `customer-${randomUUID()}`;
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, "createdAt") VALUES ($1, $2, '+919800000099', $3)`,
    [sharerId, store.tenantId, new Date().toISOString()],
  );
  const code = await coupons.getOrCreateCouponCode(store.tenantId, sharerId);
  const bound = await coupons.bindCoupon({
    tenantId: store.tenantId,
    code: code.code ?? code,
    redeemerCustomerId: store.customerId,
  });
  assert.equal(bound.ok, true, bound.error);
}

const bonusUsed = async (store) =>
  Number((await one(`SELECT "redeemerApplied" AS used FROM customer_coupons WHERE "tenantId" = $1`, [store.tenantId])).used);

for (const [name, template, place, stock] of [
  ["checkout", "retail", buy, 3],
  ["booking", "salon", book, 5],
]) {
  test(`${name} counts a coupon bonus only when the order is saved`, async () => {
    const store = await shop(template);
    await giveBonus(store);

    await whileOrdersFail(store, () => place(store));
    assert.equal(await bonusUsed(store), 0);
    assert.equal((await holdings(store)).wallet, 520);

    const response = await place(store);
    const body = await response.json();
    assert.equal(response.status, 200, body.error);
    assert.equal(await bonusUsed(store), 20);
    const held = await holdings(store);
    assert.equal(held.wallet, 500);
    assert.equal(held.orders, 1);
    assert.equal(held.stock, stock);
  });
}

/* Holds the product row locked until both checkouts have passed the stock
   check, so they reach the write together instead of depending on timing. */
async function togetherOnStock(productId, calls) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM products WHERE id = $1 FOR UPDATE", [productId]);
    const running = Promise.all(calls.map((call) => call()));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await client.query("COMMIT");
    return await running;
  } finally {
    client.release();
  }
}

test("the last of a product is sold once, and the second buyer is charged nothing", async () => {
  const store = await shop("retail");
  await db.query(`UPDATE products SET "stockQty" = 2 WHERE id = $1`, [store.productId]);
  const order = () => buy(store, { walletApplied: 100, pointsRedeemed: 20 });

  const responses = await togetherOnStock(store.productId, [order, order]);
  const [sold, refused] = responses.sort((a, b) => a.status - b.status);

  assert.equal(sold.status, 200);
  assert.equal(refused.status, 409);
  assert.deepEqual(await refused.json(), {
    error: '"Bun" is out of stock (only 0 left). Please update your cart.',
    code: "out_of_stock",
  });
  assert.deepEqual(await holdings(store), { wallet: 400, points: 30, ledger: 1, orders: 1, bookings: 0, stock: 0 });
});

test("a product without a stock count can always be ordered", async () => {
  const store = await shop("retail");
  await db.query(`UPDATE products SET "stockQty" = NULL WHERE id = $1`, [store.productId]);

  assert.equal((await buy(store)).status, 200);
});

/* ---------- stock after cancelling and reopening ---------- */

const businessOrder = await import("../../../app/api/(private)/business/orders/[id]/route.js");
const customerOrder = await import("../../../app/api/(private)/customer/orders/[id]/route.js");
const inventory = await import("../../../lib/orders/inventory.js");

async function patch(route, token, orderId, body) {
  const response = await route.PATCH(
    new Request("https://example.test", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: orderId }) },
  );
  assert.equal(response.status, 200, (await response.json()).error);
}

async function placed() {
  const store = await shop("retail");
  const response = await buy(store);
  assert.equal(response.status, 200);
  const owner = signToken({ userId: "owner", tenantId: store.tenantId, role: "owner", aud: "business" });
  return { store, owner, orderId: (await response.json()).orderId };
}

const stockOf = async (store) => (await holdings(store)).stock;

test("cancelling a storefront order returns its stock once, and reopening takes it again", async () => {
  const { store, owner, orderId } = await placed();
  const to = (status) => patch(businessOrder, owner, orderId, { status });
  assert.equal(await stockOf(store), 3);

  await to("cancelled");
  assert.equal(await stockOf(store), 5);
  await to("cancelled");
  assert.equal(await stockOf(store), 5);

  await to("pending");
  assert.equal(await stockOf(store), 3);
  await to("completed");
  assert.equal(await stockOf(store), 3);
  await to("pending");
  assert.equal(await stockOf(store), 3, "an open order still holds its stock");

  await to("cancelled");
  assert.equal(await stockOf(store), 5);
  await to("completed");
  assert.equal(await stockOf(store), 3);
});

test("a customer cancelling their own order returns its stock", async () => {
  const { store, orderId } = await placed();

  await patch(customerOrder, store.token, orderId, { action: "cancel" });

  assert.equal(await stockOf(store), 5);
});

test("an order saved before stock was recorded is left alone", async () => {
  const { store, owner, orderId } = await placed();
  await db.query(
    `UPDATE orders SET "productStockDeducted" = false, "productStockDeductions" = '{}'::jsonb WHERE id = $1`,
    [orderId],
  );

  for (const status of ["cancelled", "pending", "completed"]) {
    await patch(businessOrder, owner, orderId, { status });
    assert.equal(await stockOf(store), 3, status);
  }
});

test("an order entered by the business still takes stock only while completed", async () => {
  const store = await shop("retail");
  const orderId = `order-${randomUUID()}`;
  await db.query(
    `INSERT INTO orders (id, "tenantId", status, total, items) VALUES ($1, $2, 'pending', 200, $3)`,
    [orderId, store.tenantId, JSON.stringify([{ productId: store.productId, name: "Bun", qty: 2, unitPrice: 100 }])],
  );
  const to = async (status) => {
    await db.query(`UPDATE orders SET status = $2 WHERE id = $1`, [orderId, status]);
    await inventory.syncProductStockForOrder(store.tenantId, orderId);
    return stockOf(store);
  };

  assert.equal(await to("completed"), 3);
  assert.equal(await to("pending"), 5);
  assert.equal(await to("cancelled"), 5);
  assert.equal(await to("completed"), 3);
});

async function remove(token, orderId) {
  const response = await businessOrder.DELETE(
    new Request("https://example.test", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }),
    { params: Promise.resolve({ id: orderId }) },
  );
  assert.equal(response.status, 200, (await response.json()).error);
}

test("deleting an open storefront order returns its stock", async () => {
  const { store, owner, orderId } = await placed();

  await remove(owner, orderId);

  assert.equal(await stockOf(store), 5);
});

test("deleting a cancelled order does not return its stock twice", async () => {
  const { store, owner, orderId } = await placed();
  await patch(businessOrder, owner, orderId, { status: "cancelled" });

  await remove(owner, orderId);

  assert.equal(await stockOf(store), 5);
});

test("deleting a completed order leaves stock as sold", async () => {
  const { store, owner, orderId } = await placed();
  await db.query(`UPDATE orders SET status = 'completed' WHERE id = $1`, [orderId]);

  await remove(owner, orderId);

  assert.equal(await stockOf(store), 3);
});

/* ---------- the server's prices, not the browser's ---------- */

const line = (store, extra = {}) => ({ productId: store.productId, name: "Bun", qty: 2, unitPrice: 100, ...extra });

const savedOrder = (store) => one(`SELECT total, subtotal, items FROM orders WHERE "tenantId" = $1`, [store.tenantId]);

async function refused(store, response, status, error) {
  const body = await response.json();
  assert.equal(response.status, status, body.error);
  assert.equal(body.error, error);
  assert.deepEqual(await holdings(store), untouched);
}

test("checkout charges the listed price and name, whatever the browser sends", async () => {
  const store = await shop("retail");
  const response = await buy(store, { items: [line(store, { unitPrice: 1, price: 1, name: "Cake" })] });

  assert.equal((await response.json()).total, 200);
  const order = await savedOrder(store);
  assert.equal(Number(order.total), 200);
  assert.equal(order.items[0].unitPrice, 100);
  assert.equal(order.items[0].name, "Bun");
});

test("checkout applies the discount price, the chosen option and add-ons", async () => {
  const store = await shop("retail");
  await db.query(
    `UPDATE products SET "discountPrice" = 90, variants = $2, addons = $3 WHERE id = $1`,
    [
      store.productId,
      JSON.stringify([{ id: "size", name: "Size", options: [
        { id: "s", label: "Small", priceDelta: 0 },
        { id: "l", label: "Large", priceDelta: 30 },
      ] }]),
      JSON.stringify([{ name: "Butter", price: 15 }, { name: "Jam", price: 20 }]),
    ],
  );
  const response = await buy(store, {
    items: [line(store, { unitPrice: 1, variantOptionIds: { size: "l" }, variantLabel: "Size: Large", addons: [{ name: "Jam", price: 0 }] })],
  });

  assert.equal((await response.json()).total, 280);
  const [item] = (await savedOrder(store)).items;
  assert.equal(item.variantLabel, "Size: Large");
  assert.deepEqual(item.addons.map(({ name, price }) => ({ name, price })), [{ name: "Jam", price: 20 }]);
});

test("checkout asks to choose again when an option or add-on no longer exists", async () => {
  const store = await shop("retail");
  const error = "Please reselect the options for Bun.";

  await refused(store, await buy(store, { items: [line(store, { addons: [{ name: "Gold leaf", price: 0 }] })] }), 400, error);
  await refused(store, await buy(store, { items: [line(store, { variantLabel: "Size: Huge" })] }), 400, error);
});

test("checkout refuses items the store does not offer", async () => {
  const store = await shop("retail");
  const other = await shop("retail");
  const gone = '"Bun" is no longer available. Please update your cart.';

  await refused(store, await buy(store, { items: [line(store, { productId: "made-up" })] }), 409, gone);
  await refused(store, await buy(store, { items: [line(store, { productId: other.productId })] }), 409, gone);
  await db.query(`UPDATE products SET available = false WHERE id = $1`, [store.productId]);
  await refused(store, await buy(store), 409, gone);
});

test("checkout refuses a quantity that is not a positive whole number", async () => {
  const store = await shop("retail");
  for (const qty of [-3, 0, 1.5, "x"]) {
    await refused(store, await buy(store, { items: [line(store, { qty })] }), 400, "Invalid item quantity");
  }
});

test("checkout never redeems more points than were asked for", async () => {
  const store = await shop("retail");
  await db.query(`UPDATE tenants SET "pointValue" = 0.1 WHERE id = $1`, [store.tenantId]);

  const body = await (await buy(store, { pointsRedeemed: 3 })).json();

  assert.equal(body.pointsRedeemed, 3);
});

test("booking charges the listed price for the service", async () => {
  const store = await shop("salon");
  const response = await book(store, { service: { id: store.serviceId, name: "Free", price: 1 }, walletApplied: 500 });

  assert.equal(response.status, 200);
  const order = await savedOrder(store);
  assert.equal(Number(order.total), 300);
  assert.equal(order.items[0].name, "Haircut");
  assert.equal((await holdings(store)).wallet, 200);
});

test("booking refuses a service the store does not list", async () => {
  const store = await shop("salon");

  await refused(
    store,
    await book(store, { service: { id: "made-up", name: "Haircut", price: 1 } }),
    409,
    '"Haircut" is no longer available. Please update your cart.',
  );
});

test("a stay is priced from its room, not from the room line the browser sends", async () => {
  const store = await shop("hotel");
  const roomId = `room-${randomUUID()}`;
  await db.query(
    `INSERT INTO resources (id, "tenantId", name, price, type, "createdAt") VALUES ($1, $2, 'Sea view', 1000, 'room', $3)`,
    [roomId, store.tenantId, new Date().toISOString()],
  );
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

  const response = await book(store, {
    bookingType: "room",
    scheduledAt: `${day(10)}T12:00:00.000Z`,
    checkOut: day(12),
    resourceId: roomId,
    service: { id: roomId, name: "Sea view", price: 1 },
  });

  const body = await response.json();
  assert.equal(response.status, 200, body.error);
  assert.equal(Number((await savedOrder(store)).total), 2000);
});

test("a made-up room does not make a stay free", async () => {
  const store = await shop("hotel");
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

  const response = await book(store, {
    bookingType: "room",
    scheduledAt: `${day(10)}T12:00:00.000Z`,
    checkOut: day(12),
    resourceId: "made-up",
    service: { id: "made-up", name: "Penthouse", price: 0 },
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await holdings(store), untouched);
});

test("two bookings at once cannot both take the last table", async () => {
  const store = await shop("salon");
  const tableId = `resource-${randomUUID()}`;
  await db.query(
    `INSERT INTO resources (id, "tenantId", name, price, "stockQty", type, "createdAt")
     VALUES ($1, $2, 'Window table', 0, 1, 'table', $3)`,
    [tableId, store.tenantId, new Date().toISOString()],
  );
  const scheduledAt = "2030-03-04T10:00:00";

  /* Blocks order inserts but not reads, so both requests pass the first check. */
  const client = await db.connect();
  let responses;
  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE orders IN EXCLUSIVE MODE");
    const running = Promise.all(
      [1, 2].map(() => book(store, { scheduledAt, bookingType: "table", resourceId: tableId })),
    );
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await client.query("COMMIT");
    responses = await running;
  } finally {
    client.release();
  }

  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  assert.equal((await holdings(store)).orders, 1);
});

test("a refused order edit takes no wallet money", async () => {
  const { store, orderId } = await placed();
  const as = (role) => signToken({ userId: "u", tenantId: store.tenantId, role, aud: "business", permissions: ["orders"] });
  const edit = (role, body) =>
    businessOrder.PATCH(request(body, as(role)), { params: Promise.resolve({ id: orderId }) });
  const before = await holdings(store);

  assert.equal((await edit("owner", { walletDraw: 100, outletId: "nope" })).status, 400);
  /* With Team & Staff on, staff reach only their own bills, so this bill is not theirs to edit. */
  await grantFeature({ tenantId: store.tenantId, featureKey: "teams", isComp: true, adminNote: "test" });
  assert.equal((await edit("staff", { walletDraw: 100, assignedStaffId: "someone" })).status, 404);
  assert.deepEqual(await holdings(store), before);

  assert.equal((await edit("owner", { walletDraw: 100, outletId: null })).status, 200);
  assert.equal((await holdings(store)).wallet, before.wallet - 100);
});

const businessOrders = await import("../../../app/api/(private)/business/orders/route.js");

test("a counter booking that fails to save holds no table", async () => {
  const store = await shop("salon");
  const owner = signToken({ userId: "u", tenantId: store.tenantId, role: "owner", aud: "business" });
  const counter = (extra) =>
    businessOrders.POST(
      request(
        {
          customer: { name: "Asha" },
          items: [{ name: "Haircut", qty: 1, unitPrice: 300 }],
          mode: "booking",
          scheduledAt: "2030-01-01T10:00:00",
          ...extra,
        },
        owner,
      ),
    );

  /* PostgreSQL refuses a NUL character, and only the order stores this field. */
  assert.equal((await counter({ cakeMessage: "a\u0000b" })).status, 500);
  const failed = await holdings(store);
  assert.equal(failed.orders, 0);
  assert.equal(failed.bookings, 0);

  assert.equal((await counter({})).status, 201);
  assert.equal((await holdings(store)).bookings, 1);
});

