/*
 * Which source a visit is reported under, from its referring address. Runs
 * against a disposable database. See database.test.mjs for how to run.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes("test")) {
  throw new Error("Set TEST_DATABASE_URL to a disposable database with 'test' in its name");
}
process.env.DATABASE_URL = url;

const { getDb, ensureSchema } = await import("../../../lib/core/mongodb.js");
const { logTrafficEvent } = await import("../../../lib/platform/platform-analytics.js");

let db;

before(async () => {
  await ensureSchema();
  db = getDb();
});

after(() => db?.end());

async function sourceOf(host) {
  const visitorId = `visitor-${randomUUID()}`;
  await logTrafficEvent({ visitorId, eventType: "page_view", referrer: `https://${host}/page` });
  const { rows } = await db.query(
    `SELECT source FROM platform_traffic_events WHERE "visitorId" = $1`,
    [visitorId],
  );
  return rows[0].source;
}

test("X, its short links and its old domain count as X / Twitter", async () => {
  for (const host of ["x.com", "www.x.com", "mobile.x.com", "t.co", "twitter.com", "mobile.twitter.com"]) {
    assert.equal(await sourceOf(host), "X / Twitter", host);
  }
});

test("other sites that only contain those letters keep their own name", async () => {
  for (const host of ["flipkart.com", "netflix.com", "microsoft.com", "wix.com", "reddit.com", "x.company.in"]) {
    assert.equal(await sourceOf(host), host);
  }
});
