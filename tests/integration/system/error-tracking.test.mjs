/*
 * Error records against a disposable database. See database.test.mjs for how to
 * run.
 */
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { applyMigrations } = await import("../../../lib/core/migration-runner.mjs");
const route = await import("../../../app/api/(public)/client-error/route.js");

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
  await db.query(`DELETE FROM error_events`);
});

after(() => db?.end());

const report = (body) =>
  route.POST(
    new Request("https://example.test/api/client-error", { method: "POST", body: JSON.stringify(body) }),
  );

test("a browser crash is stored once and counted, and old rows are removed", async () => {
  await db.query(
    `INSERT INTO error_events (fingerprint, kind, message, "lastSeenAt")
     VALUES ('old', 'server', 'old', NOW() - INTERVAL '31 days')`,
  );
  const body = { message: "Cannot read x of 9800000001", path: "/t/shop?ref=abc" };

  assert.equal((await report(body)).status, 200);
  assert.equal((await report(body)).status, 200);

  const { rows } = await db.query(`SELECT * FROM error_events`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "browser");
  assert.equal(rows[0].count, 2);
  assert.equal(rows[0].message, "Cannot read x of [number]");
  assert.equal(rows[0].path, "/t/shop");
});

test("a report without a message is refused", async () => {
  assert.equal((await report({ path: "/" })).status, 400);
});
