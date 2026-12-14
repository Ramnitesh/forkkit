import assert from "node:assert/strict";
import test from "node:test";
import { logSlowQueries, slowQueryThreshold } from "../../../../lib/core/db-pool.mjs";

const after = (milliseconds, value) => new Promise((resolve) => setTimeout(resolve, milliseconds, value));

function fakeClient(delay) {
  return {
    query(_query, values, callback) {
      const done = typeof values === "function" ? values : callback;
      if (done) return void after(delay).then(() => done(null, { rows: [1] }));
      return after(delay, { rows: [1] });
    },
  };
}

test("the threshold falls back to one second and 0 turns the log off", () => {
  assert.equal(slowQueryThreshold(undefined), 1000);
  assert.equal(slowQueryThreshold(""), 1000);
  assert.equal(slowQueryThreshold("nonsense"), 1000);
  assert.equal(slowQueryThreshold("250"), 250);
  assert.equal(slowQueryThreshold("0"), 0);

  const client = fakeClient(0);
  const original = client.query;
  assert.equal(logSlowQueries(client, 0).query, original);
});

test("a slow query is logged without its values", async () => {
  const logged = [];
  const client = logSlowQueries(fakeClient(30), 10, (_label, entry) => logged.push(entry));

  const result = await client.query(`SELECT *\n  FROM users\n  WHERE phone = $1 AND name = 'Asha'`, ["+919800000001"]);

  assert.deepEqual(result, { rows: [1] });
  assert.equal(logged.length, 1);
  assert.equal(logged[0].query, "SELECT * FROM users WHERE phone = $1 AND name = '?'");
  assert.ok(logged[0].durationMs >= 10);
  assert.doesNotMatch(JSON.stringify(logged), /9800000001|Asha/);
});

test("queries that take a callback are timed too, and fast ones are not logged", async () => {
  const logged = [];
  const report = (_label, entry) => logged.push(entry);

  const slow = logSlowQueries(fakeClient(30), 10, report);
  const rows = await new Promise((resolve) => slow.query("SELECT 1", [], (_error, result) => resolve(result.rows)));
  assert.deepEqual(rows, [1]);
  assert.equal(logged.length, 1);

  await logSlowQueries(fakeClient(0), 1000, report).query("SELECT 2");
  assert.equal(logged.length, 1);
});
