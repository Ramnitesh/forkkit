/*
 * Which existing bookings use up a resource, and what a resource line is
 * billed. Runs against a disposable database. See database.test.mjs for how to
 * run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";
import { storeInstant } from "../../../lib/core/store-time.mjs";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const bookings = await import("../../../lib/bookings/bookings.js");
const { checkBookingAvailability } = await import("../../../lib/bookings/booking-availability.js");

let db;

before(async () => {
  await ensureSchema();
  db = getDb();
});

after(() => db?.end());

const slot = "2027-03-10T11:00";

async function chair(stockQty = 1) {
  const tenantId = `tenant-${randomUUID()}`;
  const resourceId = `resource-${randomUUID()}`;
  await db.query(`INSERT INTO tenants (id, slug, name) VALUES ($1, $1, 'Salon')`, [tenantId]);
  await db.query(
    `INSERT INTO resources (id, "tenantId", name, type, price, "stockQty", "createdAt")
     VALUES ($1, $2, 'Chair', 'chair', 300, $3, $4)`,
    [resourceId, tenantId, stockQty, new Date().toISOString()],
  );
  return { tenantId, resourceId };
}

async function outlet(store) {
  const id = `outlet-${randomUUID()}`;
  await db.query(
    `INSERT INTO outlets (id, "tenantId", slug, name, "createdAt") VALUES ($1, $2, $1, 'Branch', $3)`,
    [id, store.tenantId, new Date().toISOString()],
  );
  return id;
}

/* A booking as the counter saves it: a booking row and its order. */
async function counterBooking(store, { mode, scheduledAt = slot, checkOut = null, outletId = null }) {
  const booking = await bookings.createBooking(db, {
    tenantId: store.tenantId,
    outletId,
    scheduledAt,
    checkOut,
    resourceId: store.resourceId,
    status: "pending",
  });
  await db.query(
    `INSERT INTO orders (id, "tenantId", "outletId", mode, "scheduledAt", "checkOut", "resourceId",
                         "bookingId", status, items, subtotal, total, "createdAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', '[]'::jsonb, 0, 0, $9)`,
    [randomUUID(), store.tenantId, outletId, mode, scheduledAt, checkOut, store.resourceId, booking.id, new Date().toISOString()],
  );
}

const online = (store, extra) =>
  checkBookingAvailability(db, {
    tenant: { id: store.tenantId },
    scheduledDate: new Date(storeInstant(slot)),
    scheduledAt: slot,
    isStay: false,
    selectedResources: [{ id: store.resourceId, quantity: 1 }],
    validatedResourceIds: [store.resourceId],
    ...extra,
  });

for (const mode of ["booking", "appointment", "reservation"]) {
  test(`online booking sees a counter ${mode}`, async () => {
    const store = await chair();
    await counterBooking(store, { mode });

    assert.equal((await online(store)).status, 409);
  });
}

test("an online stay sees a counter reservation", async () => {
  const store = await chair();
  await counterBooking(store, { mode: "reservation", checkOut: "2027-03-12" });

  const result = await online(store, { isStay: true, checkOutDate: "2027-03-11" });

  assert.equal(result.status, 409);
});

test("a shared resource is used up across outlets and by bookings with none", async () => {
  for (const bookedAt of ["outlet", "none"]) {
    const store = await chair();
    const [here, there] = [await outlet(store), await outlet(store)];
    await counterBooking(store, { mode: "booking", outletId: bookedAt === "outlet" ? here : null });

    const left = await bookings.getResourceBookingAvailability(db, {
      tenantId: store.tenantId,
      resourceIds: [store.resourceId],
      scheduledAt: slot,
      outletId: there,
    });

    assert.equal(left[store.resourceId].remaining, 0, `booked at ${bookedAt}`);
  }
});

test("a resource on two lines is billed once per line and claimed in total", async () => {
  const store = await chair(5);
  const line = (qty) => ({ productId: store.resourceId, resourceId: store.resourceId, qty });
  const price = (items, extra) =>
    bookings.applyResourcePricing(db, { tenantId: store.tenantId, items, ...extra });

  for (const extra of [{}, { resourceQuantities: { [store.resourceId]: 3 } }]) {
    const priced = await price([line(1), line(2)], extra);

    assert.deepEqual(priced.items.map((item) => item.qty), [1, 2]);
    assert.equal(priced.resourceQuantities[store.resourceId], 3);
  }

  assert.equal((await price([line(3), line(3)])).ok, false);
});
