/*
 * A store can only delete its own images. Cloudinary is never reached. Runs
 * against a disposable database; see database.test.mjs for how to run.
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
/* Placeholders so the OTP client can be constructed. Nothing is ever sent. */
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { signToken } = await import("../../../lib/auth/auth.js");
const images = await import("../../../app/api/(private)/business/delete-image/route.js");
const folders = await import("../../../app/api/(private)/business/delete-folder/route.js");

const tenantId = `tenant-${randomUUID()}`;
let db;

before(async () => {
  await ensureSchema();
  db = getDb();
  await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Store', 'active')`, [
    tenantId,
  ]);
});

after(() => db?.end());

const call = (body) =>
  new Request("https://example.test/api/business/x", {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${signToken({ userId: "u1", tenantId, role: "owner", aud: "business" })}`,
    },
    body: JSON.stringify(body),
  });

test("another store's image is not deleted", async () => {
  const theirs = "https://res.cloudinary.com/demo/image/upload/v1/indocia/test/other/settings/logo/x.webp";
  const response = await images.DELETE(call({ storefrontId: tenantId, images: [theirs] }));
  const result = await response.json();

  assert.equal(result.success, false);
  assert.equal(result.results[0].error, "This image does not belong to your store");
});

test("a folder delete cannot reach above the store or take all of it", async () => {
  for (const folder of ["/", "../other", "products/../.."]) {
    const response = await folders.DELETE(call({ storefrontId: tenantId, folder }));
    assert.equal(response.status, 400, folder);
  }
});
