import assert from "node:assert/strict";
import test from "node:test";
import {
  captureConsoleErrors,
  createErrorRecorder,
  describeError,
  scrub,
} from "../../../../lib/core/error-tracking.mjs";

test("personal data and secrets are scrubbed", () => {
  const out = scrub(
    "phone +91 98000 00001 mail a.b@shop.in token eyJhbGci.eyJzdWIi.sig " +
      "db postgres://user:hunter2@host/app order 3f2b8c1a-1111-2222-3333-444455556666",
  );
  for (const secret of ["98000", "a.b@shop.in", "eyJ", "hunter2", "3f2b8c1a"]) {
    assert.equal(out.includes(secret), false, secret);
  }
});

test("the same fault is one group, and a query string is never kept", () => {
  const at = (line) => ({ message: "boom 123456", stack: `Error: boom\n    at save (a.js:${line}:1)` });
  const first = describeError({ kind: "server", error: at(10), path: "/t/shop?key=secret" });
  const second = describeError({ kind: "server", error: at(99) });

  assert.equal(first.fingerprint, second.fingerprint);
  assert.equal(first.path, "/t/shop");
});

const fakeDb = (rows = [], failure) => ({
  query: async (sql, params) => {
    if (failure) throw failure;
    if (sql.includes("INSERT")) rows.push(params);
  },
});

test("a logged and a reported error in one tick are written once, with the path", async () => {
  const rows = [];
  const record = createErrorRecorder({ getDb: () => fakeDb(rows), warn: () => {} });
  const error = new Error("boom");

  const logged = record({ kind: "server", error });
  record({ kind: "server", error, path: "/api/x" });
  await logged;

  assert.equal(rows.length, 1);
  assert.equal(rows[0][5], "/api/x");
});

test("an error storm is capped, and a missing table stops the writes", async () => {
  const rows = [];
  const record = createErrorRecorder({ getDb: () => fakeDb(rows), warn: () => {}, now: () => 1e9 });
  for (let i = 0; i < 200; i += 1) await record({ kind: "server", error: new Error(`e${i}`) });
  assert.equal(rows.length, 60);

  const warnings = [];
  let calls = 0;
  const off = createErrorRecorder({
    getDb: () => {
      calls += 1;
      return fakeDb([], Object.assign(new Error("no table"), { code: "42P01" }));
    },
    warn: (...args) => warnings.push(args),
  });
  await off({ kind: "server", error: new Error("a") });
  await off({ kind: "server", error: new Error("b") });
  assert.equal(calls, 1);
  assert.equal(warnings.length, 1);
});

test("console.error still logs, and records only Error objects", () => {
  const logged = [];
  const recorded = [];
  const target = { error: (...args) => logged.push(args) };
  captureConsoleErrors((report) => recorded.push(report), target);

  target.error("plain message");
  target.error("Save failed:", new Error("boom"));

  assert.equal(logged.length, 2);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].label, "Save failed:");
});
