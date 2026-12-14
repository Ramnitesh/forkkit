/*
 * Whether a booking's room, table or slot is free. See database.test.mjs for
 * how to run.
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
const { findBookingResources, checkBookingAvailability } = await import("../../../lib/bookings/booking-availability.js");
const picker = await import("../../../app/api/(public)/booking/availability/route.js");

let db;
before(async () => {
  await ensureSchema();
  db = getDb();
});
after(() => db?.end());

async function store() {
  const id = randomUUID();
  await db.query(
    `INSERT INTO tenants (id, slug, name, "whatsappNumber", "prepTimeMins") VALUES ($1, $1, 'Store', '+919800000000', 30)`,
    [id],
  );
  return { id, prepTimeMins: 30 };
}

async function resource(tenant, stockQty) {
  const id = randomUUID();
  await db.query(
    `INSERT INTO resources (id, "tenantId", name, price, "stockQty", type, "createdAt") VALUES ($1, $2, 'Room', 100, $3, 'room', $4)`,
    [id, tenant.id, stockQty, new Date().toISOString()],
  );
  return id;
}

async function booked(tenant, { resourceId = null, at, checkOut = null, status = "new" }) {
  await db.query(
    `INSERT INTO orders (id, "tenantId", mode, status, "scheduledAt", "checkOut", "resourceId", customer)
     VALUES ($1, $2, 'booking', $3, $4, $5, $6, '{}')`,
    [randomUUID(), tenant.id, status, at, checkOut, resourceId],
  );
}

async function check(tenant, { at, checkOut, rooms = {} }) {
  const selections = Object.entries(rooms).map(([id, quantity]) => ({ id, quantity }));
  const found = await findBookingResources(db, tenant.id, selections, Object.keys(rooms));
  if (!found.ok) return found;
  return checkBookingAvailability(db, {
    tenant,
    scheduledDate: new Date(storeInstant(at)),
    scheduledAt: at,
    isStay: Boolean(checkOut),
    checkOutDate: checkOut || null,
    selectedResources: found.selectedResources,
    validatedResourceIds: found.validatedResourceIds,
  });
}

const SLOT = "2030-03-04T10:00:00";

test("another store's table cannot be booked, nor more units than exist", async () => {
  const [mine, other] = [await store(), await store()];
  const theirs = await resource(other, 1);
  const table = await resource(mine, 2);

  assert.equal((await check(mine, { at: SLOT, rooms: { [theirs]: 1 } })).error, "Selected resource is not available");
  assert.equal((await check(mine, { at: SLOT, rooms: { [table]: 3 } })).error, "Only 2 Room can be booked");
});

test("a taken table refuses the same slot and accepts the next one", async () => {
  const shop = await store();
  const table = await resource(shop, 1);
  await booked(shop, { resourceId: table, at: SLOT });

  assert.equal((await check(shop, { at: SLOT, rooms: { [table]: 1 } })).ok, false);
  assert.equal((await check(shop, { at: "2030-03-04T10:30:00", rooms: { [table]: 1 } })).ok, true);
});

test("a cancelled booking frees its table", async () => {
  const shop = await store();
  const table = await resource(shop, 1);
  await booked(shop, { resourceId: table, at: SLOT, status: "cancelled" });

  assert.equal((await check(shop, { at: SLOT, rooms: { [table]: 1 } })).ok, true);
});

test("a store without resources takes one booking a slot", async () => {
  const shop = await store();
  assert.equal((await check(shop, { at: SLOT })).ok, true);
  await booked(shop, { at: SLOT });
  assert.equal((await check(shop, { at: SLOT })).ok, false);
});

test("a stay needs a check-out after check-in, and counts its nights", async () => {
  const shop = await store();
  const room = await resource(shop, 1);
  const rooms = { [room]: 1 };

  assert.equal((await check(shop, { at: "2030-04-10T12:00:00", checkOut: "2030-04-10", rooms })).error, "check-out must be after check-in");
  assert.equal((await check(shop, { at: "2030-04-10T12:00:00", checkOut: "2030-04-13", rooms })).stayNights, 3);
});

test("a stay cannot overlap a room with no free stock", async () => {
  const shop = await store();
  const room = await resource(shop, 1);
  await booked(shop, { resourceId: room, at: "2030-04-10T12:00:00", checkOut: "2030-04-12" });

  const result = await check(shop, { at: "2030-04-11T12:00:00", checkOut: "2030-04-13", rooms: { [room]: 1 } });
  assert.equal(result.ok, false);
});

test("a slot cannot take more units than are left", async () => {
  const shop = await store();
  const table = await resource(shop, 2);
  await booked(shop, { resourceId: table, at: SLOT });

  assert.equal((await check(shop, { at: SLOT, rooms: { [table]: 2 } })).ok, false);
});

test("a cancelled booking frees a slot in a store without resources", async () => {
  const shop = await store();
  await booked(shop, { at: SLOT, status: "cancelled" });

  assert.equal((await check(shop, { at: SLOT })).ok, true);
});

test("a stay is measured against its busiest night, not every booking it touches", async () => {
  const shop = await store();
  const room = await resource(shop, 2);
  await booked(shop, { resourceId: room, at: "2030-04-10T12:00:00", checkOut: "2030-04-11" });
  await booked(shop, { resourceId: room, at: "2030-04-11T12:00:00", checkOut: "2030-04-12" });
  const stay = (quantity) =>
    check(shop, { at: "2030-04-10T12:00:00", checkOut: "2030-04-12", rooms: { [room]: quantity } });

  assert.equal((await stay(1)).ok, true);
  assert.equal((await stay(2)).ok, false);
});

test("a table booked at 10:00 is still taken at 10:15", async () => {
  const shop = await store();
  const table = await resource(shop, 1);
  await booked(shop, { resourceId: table, at: SLOT });

  assert.equal((await check(shop, { at: "2030-03-04T10:15:00", rooms: { [table]: 1 } })).ok, false);
});

test("times written with Z are compared as the same clock as local ones", async () => {
  const shop = await store();
  const table = await resource(shop, 1);
  await booked(shop, { resourceId: table, at: new Date(storeInstant(SLOT)).toISOString() });
  const at = (time) => check(shop, { at: time, rooms: { [table]: 1 } });

  assert.equal((await at(SLOT)).ok, false);
  assert.equal((await at("2030-03-04T09:45:00")).ok, false);
  assert.equal((await at("2030-03-04T09:30:00")).ok, true);
  assert.equal((await at("2030-03-04T10:30:00")).ok, true);
});

test("back-to-back bookings use one unit between them, not two", async () => {
  const shop = await store();
  const table = await resource(shop, 2);
  await booked(shop, { resourceId: table, at: SLOT });
  await booked(shop, { resourceId: table, at: "2030-03-04T10:30:00" });
  const between = (quantity) => check(shop, { at: "2030-03-04T10:15:00", rooms: { [table]: quantity } });

  assert.equal((await between(1)).ok, true);
  assert.equal((await between(2)).ok, false);
  assert.equal((await check(shop, { at: "2030-03-04T10:15:00" })).ok, true);
});

test("a stay with no room chosen needs one room free each night", async () => {
  const shop = await store();
  const room = await resource(shop, 2);
  await booked(shop, { resourceId: room, at: "2030-04-10T12:00:00", checkOut: "2030-04-11" });
  await booked(shop, { resourceId: room, at: "2030-04-11T12:00:00", checkOut: "2030-04-12" });
  const stay = () => check(shop, { at: "2030-04-10T12:00:00", checkOut: "2030-04-12" });

  assert.equal((await stay()).ok, true);
  await booked(shop, { resourceId: room, at: "2030-04-11T12:00:00", checkOut: "2030-04-12" });
  assert.equal((await stay()).ok, false);
});

test("the room picker shows what booking would accept", async () => {
  const shop = await store();
  const room = await resource(shop, 2);
  await booked(shop, { resourceId: room, at: "2030-04-10T12:00:00", checkOut: "2030-04-11" });
  await booked(shop, { resourceId: room, at: "2030-04-11T12:00:00", checkOut: "2030-04-12" });
  const shown = async () => {
    const response = await picker.GET(
      new Request(`https://example.test?tenantSlug=${shop.id}&checkIn=2030-04-10&checkOut=2030-04-12`),
    );
    return (await response.json()).rooms[0];
  };

  assert.equal((await shown()).remaining, 1);
  await booked(shop, { resourceId: room, at: "2030-04-11T12:00:00", checkOut: "2030-04-12" });
  assert.equal((await shown()).remaining, 0);
});
