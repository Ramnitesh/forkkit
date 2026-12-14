/*
 * What the platform's bulk import accepts. See database.test.mjs for how to run.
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

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { bulkDataPost } = await import("../../../app/api/_lib/platform/bulk-data.js");

let db;
before(async () => {
  await ensureSchema();
  db = getDb();
});
after(() => db?.end());

test("bulk import skips negative prices and discounts", async () => {
  const tenantId = randomUUID();
  await db.query(
    `INSERT INTO tenants (id, slug, name, "whatsappNumber", "prepTimeMins") VALUES ($1, $1, 'Store', '+919800000000', 30)`,
    [tenantId],
  );
  const item = (name, price, discountPrice = null) => ({ category: "Cakes", name, price, discountPrice });

  const response = await bulkDataPost({
    db,
    action: "bulk-data",
    body: {
      tenantId,
      categories: [{ name: "Cakes" }],
      products: [item("Free", 0), item("Plain", 100, 80), item("Minus", -5), item("Minus off", 100, -1)],
    },
  });
  const result = await response.json();

  assert.equal(result.summary.productsCreated, 2);
  assert.deepEqual(
    result.skipped.map((entry) => [entry.product.name, entry.reason]),
    [
      ["Minus", "Price cannot be negative."],
      ["Minus off", "Discount price cannot be negative."],
    ],
  );
});
