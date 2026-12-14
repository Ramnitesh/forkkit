/*
 * The bell feeds: unread counts, and old read rows cleared when a new one is
 * written. Runs against a disposable database; see database.test.mjs for how to
 * run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;
/* No push keys, so nothing is ever sent. */
delete process.env.WEB_PUSH_PUBLIC_KEY;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const notifications = await import("../../../lib/messaging/notifications.js");

const tenantId = `tenant-${randomUUID()}`;
const customerId = `customer-${randomUUID()}`;
const longAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
let db;

before(async () => {
  await ensureSchema();
  db = getDb();
});

after(() => db?.end());

const titles = (feed) => feed.notifications.map((row) => row.title);

test("the store feed counts unread rows and clears old read ones", async () => {
  await notifications.createNotification(tenantId, { title: "old read" });
  await notifications.createNotification(tenantId, { title: "old unread" });
  await db.query(`UPDATE notifications SET "createdAt" = $2 WHERE "tenantId" = $1`, [tenantId, longAgo]);
  await db.query(`UPDATE notifications SET read = true WHERE "tenantId" = $1 AND title = 'old read'`, [tenantId]);

  await notifications.createNotification(tenantId, { title: "new" });
  const feed = await notifications.listNotifications(tenantId);

  assert.deepEqual(titles(feed), ["new", "old unread"]);
  assert.equal(feed.unread, 2);
});

test("the shopper feed counts unread rows and clears old read ones", async () => {
  const write = (title) =>
    notifications.createCustomerNotification(tenantId, customerId, { orderId: "o1", title });

  await write("old read");
  await db.query(`UPDATE customer_notifications SET read = true, "createdAt" = $2 WHERE "tenantId" = $1`, [
    tenantId,
    longAgo,
  ]);

  await write("new");
  const feed = await notifications.listCustomerNotifications(tenantId, customerId);

  assert.deepEqual(titles(feed), ["new"]);
  assert.equal(feed.unread, 1);
});

test("business notification sound preferences are saved per tenant and user", async () => {
  const userId = `user-${randomUUID()}`;
  const otherTenantId = `tenant-${randomUUID()}`;

  await notifications.saveBusinessNotificationSound(
    tenantId,
    userId,
    "storefront",
  );

  assert.equal(
    await notifications.getBusinessNotificationSound(tenantId, userId),
    "storefront",
  );
  assert.equal(
    await notifications.getBusinessNotificationSound(otherTenantId, userId),
    "classic",
  );
});
