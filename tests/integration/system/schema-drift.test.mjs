/*
 * Older table shapes must be corrected by migration 0006. Runs against a
 * disposable database; see database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test, { after, before } from "node:test";
import "../resolve-aliases.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const followups = await import("../../../lib/platform/platform-followups.js");
const { logVisit } = await import("../../../lib/business/customer-activity.js");

const sql = await readFile(
  new URL("../../../migrations/0006_fix_followup_and_visit_columns.up.sql", import.meta.url),
  "utf8",
);
const tenantId = `tenant-${randomUUID()}`;
let db;

before(async () => {
  await ensureSchema();
  db = getDb();
  await db.query(`INSERT INTO tenants (id, slug, name, status) VALUES ($1, $1, 'Drift', 'active')`, [
    tenantId,
  ]);
});

after(() => db?.end());

test("an old follow-up table keeps its notes and accepts new ones", async () => {
  await db.query(`DROP TABLE IF EXISTS platform_followups`);
  await db.query(`CREATE TABLE platform_followups (
    id text PRIMARY KEY, "tenantId" text, title text NOT NULL, notes text,
    status text NOT NULL DEFAULT 'open', "nextFollowUpAt" text, "createdBy" text,
    "createdByName" text, "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now())`);
  await db.query(`INSERT INTO platform_followups (id, "tenantId", title) VALUES ('old', $1, 'Called')`, [
    tenantId,
  ]);

  await db.query(sql);
  await db.query(sql); // safe to run again

  const added = await followups.addFollowupNote({ tenantId, note: "Called again" });
  assert.equal(added.ok, true, added.error);

  const queue = await followups.getFollowupQueue({ q: tenantId });
  assert.equal(queue.items[0].noteCount, 2);
  assert.equal(queue.items[0].lastNote.note, "Called again");

  const detail = await followups.getFollowupDetail({ tenantId });
  assert.deepEqual(detail.notes.map((row) => row.note).sort(), ["Called", "Called again"]);
});

test("a storefront visit can be saved on a newly built database", async () => {
  await db.query(sql);
  const visitorId = `visitor-${randomUUID()}`;

  await logVisit({ tenantId, visitorId, path: "/", referrer: "https://example.test" });

  const { rows } = await db.query(`SELECT referrer FROM storefront_visits WHERE "visitorId" = $1`, [
    visitorId,
  ]);
  assert.equal(rows[0]?.referrer, "https://example.test");
});
