/*
 * The price rules when a merchant edits a product, the same as when creating
 * one. See database.test.mjs for how to run.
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
process.env.JWT_SECRET ||= `test-${randomUUID()}-${randomUUID()}`;
/* Placeholders so the OTP client can be constructed. Nothing is ever sent. */
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { signToken } = await import("../../../lib/auth/jwt.mjs");
const route = await import("../../../app/api/(private)/business/products/[id]/route.js");

let db;
let tenantId;
before(async () => {
  await ensureSchema();
  db = getDb();
  tenantId = randomUUID();
  await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Store', 'active')`, [tenantId]);
});
after(() => db?.end());

/** A product priced 100 with a discount of 80, and a way to edit it. */
async function product() {
  const id = randomUUID();
  await db.query(
    `INSERT INTO products (id, "tenantId", name, price, "discountPrice") VALUES ($1, $2, 'Bun', 100, 80)`,
    [id, tenantId],
  );
  const token = signToken({ userId: randomUUID(), tenantId, role: "owner", aud: "business" });
  return {
    async edit(body) {
      const response = await route.PUT(
        new Request("https://example.test", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id }) },
      );
      return { status: response.status, error: (await response.json()).error };
    },
    async prices() {
      const { rows } = await db.query(`SELECT price, "discountPrice" FROM products WHERE id = $1`, [id]);
      return [Number(rows[0].price), rows[0].discountPrice === null ? null : Number(rows[0].discountPrice)];
    },
  };
}

test("an edit with a bad price or discount is refused and saves nothing", async () => {
  const PRICE = "Price must be zero or more.";
  const DISCOUNT = "Discount price must be between zero and the product price.";
  const bun = await product();

  for (const [body, message] of [
    [{ price: -5, discountPrice: null }, PRICE],
    [{ price: "abc" }, PRICE],
    [{ price: null }, PRICE],
    [{ price: "" }, PRICE],
    [{ discountPrice: -1 }, DISCOUNT],
    [{ discountPrice: 101 }, DISCOUNT],
    [{ price: 100, discountPrice: "abc" }, DISCOUNT],
    [{ price: 50 }, DISCOUNT], // below the stored discount of 80
  ]) {
    assert.deepEqual(await bun.edit(body), { status: 400, error: message }, JSON.stringify(body));
  }

  assert.deepEqual(await bun.prices(), [100, 80]);
});

test("good edits and edits that leave prices alone still save", async () => {
  const bun = await product();

  for (const [body, saved] of [
    [{ price: 120, discountPrice: 90 }, [120, 90]],
    [{ price: 60, discountPrice: "" }, [60, null]],
    [{ price: 0, discountPrice: null }, [0, null]],
    [{ price: "70", discountPrice: "70" }, [70, 70]],
    [{ discountPrice: 0 }, [70, 0]],
    [{ available: false }, [70, 0]],
  ]) {
    assert.equal((await bun.edit(body)).status, 200, JSON.stringify(body));
    assert.deepEqual(await bun.prices(), saved, JSON.stringify(body));
  }
});
