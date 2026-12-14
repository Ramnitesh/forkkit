/*
 * The Orders date filter reads every saved time as the right instant, whatever
 * zone the database runs in. Runs against a disposable database; see
 * database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import pg from "pg";
import "../resolve-aliases.mjs";

import { bindFulfillmentInstant } from "../../../lib/orders/order-window.js";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}

process.env.DATABASE_URL = url;
const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { listOrders } = await import("../../../lib/orders/order-list.js");

const client = new pg.Client({ connectionString: url });
await client.connect();
after(() => Promise.all([client.end(), getDb().end()]));

/* 8 pm in India, in each shape the table holds. */
const EIGHT_PM = [
  "2026-12-20T20:00",
  "2026-12-20T20:00:00",
  "2026-12-20T20:00:00+05:30",
  "2026-12-20T14:30:00.000Z",
];

async function instant(saved, zone) {
  const params = [saved];
  const { expression } = bindFulfillmentInstant(params, zone);
  const { rows } = await client.query(
    `SELECT ${expression} AS at FROM (SELECT $1::text AS "scheduledAt", ''::text AS "createdAt") o`,
    params,
  );

  return rows[0].at.toISOString();
}

test("every shape is the same instant, with or without a zone from the caller", async () => {
  for (const database of ["UTC", "Asia/Kolkata", "America/New_York"]) {
    await client.query(`SET TIME ZONE '${database}'`);
    for (const zone of ["+05:30", "+0530", "", null]) {
      for (const saved of EIGHT_PM) {
        assert.equal(await instant(saved, zone), "2026-12-20T14:30:00.000Z", `${database} ${zone} ${saved}`);
      }
    }
  }
});

test("a plain time is read in the caller's zone, and a plain date is not a zone", async () => {
  assert.equal(await instant("2026-12-20T20:00", "Z"), "2026-12-20T20:00:00.000Z");
  assert.equal(await instant("2026-12-20", "+05:30"), "2026-12-19T18:30:00.000Z");
});

test("the needs-attention list keeps a plain booking time still ahead", async () => {
  await ensureSchema();
  const db = getDb();
  const tenantId = `tenant-${randomUUID()}`;
  await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Store', 'active')`, [tenantId]);

  /* An hour from now on the store's clock, saved plain as the storefront does. */
  const soon = new Date(Date.now() + (330 + 60) * 60_000).toISOString().slice(0, 19);
  const id = randomUUID();
  await db.query(
    `INSERT INTO orders (id, "tenantId", mode, status, "scheduledAt", items, customer, "createdAt")
     VALUES ($1, $2, 'booking', 'ready', $3, '[]', '{}', $4)`,
    [id, tenantId, soon, new Date().toISOString()],
  );

  const list = await listOrders({
    db,
    user: { tenantId, role: "owner", userId: "u1" },
    searchParams: new URLSearchParams("status=pending,confirmed&from=2020-01-01T00:00:00Z&tz=%2B05%3A30"),
  });

  assert.deepEqual(list.orders.map((order) => order.id), [id]);
  assert.equal(list.total, 1);
});
