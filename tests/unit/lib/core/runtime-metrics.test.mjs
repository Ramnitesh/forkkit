import assert from "node:assert/strict";
import test from "node:test";

import { createRuntimeMetricsSnapshot } from "../../../../lib/core/runtime-metrics.mjs";

test("runtime metrics report uninitialized database state", () => {
  assert.deepEqual(
    createRuntimeMetricsSnapshot({
      pool: null,
      now: () => 1_700_000_000_000,
    }),
    {
      timestamp: "2023-11-14T22:13:20.000Z",
      database: { status: "not_initialized" },
    },
  );
});

test("runtime metrics normalize PostgreSQL pool counters", () => {
  const snapshot = createRuntimeMetricsSnapshot({
    pool: {
      totalCount: 3,
      idleCount: 2,
      waitingCount: 1,
      options: { max: 10 },
    },
    now: () => 1_700_000_000_000,
  });

  assert.deepEqual(snapshot.database.pool, {
    total: 3,
    idle: 2,
    waiting: 1,
    max: 10,
  });
});
