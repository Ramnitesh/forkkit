/*
 * Saving a bulk product import. See database.test.mjs for how to run.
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
const { importProducts } = await import("../../../lib/catalog/import/commit.js");

let db;
before(async () => {
  await ensureSchema();
  db = getDb();
});
after(() => db?.end());

async function store() {
  const tenantId = randomUUID();
  await db.query(
    `INSERT INTO tenants (id, slug, name, "whatsappNumber", "prepTimeMins") VALUES ($1, $1, 'Store', '+919800000000', 30)`,
    [tenantId],
  );
  return tenantId;
}

const unlimited = { productLimit: null, categoryLimit: null };
const add = (name, price = "100", category = "Cakes") => ({ action: "create", name, price, category });
const products = async (tenantId) =>
  (
    await db.query(`SELECT id, name, price, "discountPrice", slug FROM products WHERE "tenantId" = $1 ORDER BY name`, [
      tenantId,
    ])
  ).rows;

const run = (tenantId, rows, limits = unlimited) => importProducts(db, { tenantId, labelKind: "diet", limits, rows });

test("adds products and their categories, then updates only filled fields", async () => {
  const tenantId = await store();

  assert.deepEqual(await run(tenantId, [add("Truffle"), add("Tea", "20", "Drinks"), add("Truffle")]), {
    created: 3,
    updated: 0,
    categoriesCreated: 2,
  });

  const [, , second] = await products(tenantId);
  await run(tenantId, [{ action: "update", productId: second.id, name: "Truffle", price: "150" }]);
  const updated = (await products(tenantId)).find((product) => product.id === second.id);

  assert.equal(Number(updated.price), 150);
  assert.equal(updated.slug, second.slug);
});

test("over the plan limit nothing is saved", async () => {
  const tenantId = await store();

  await assert.rejects(run(tenantId, [add("A"), add("B")], { productLimit: 1, categoryLimit: null }), {
    code: "PRODUCT_LIMIT_REACHED",
  });
  await assert.rejects(
    run(tenantId, [add("A"), add("B", "1", "Other")], { productLimit: null, categoryLimit: 1 }),
    { code: "CATEGORY_LIMIT_REACHED" },
  );
  assert.equal((await products(tenantId)).length, 0);
});

test("another store's product is not updated, and the rest is rolled back", async () => {
  const mine = await store();
  const theirs = await store();
  await run(theirs, [add("Truffle")]);
  const [product] = await products(theirs);

  await assert.rejects(
    run(mine, [add("New"), { action: "update", productId: product.id, name: "Truffle", price: "1" }]),
    { status: 404 },
  );
  assert.equal((await products(mine)).length, 0);
  assert.equal(Number((await products(theirs))[0].price), 100);
});
