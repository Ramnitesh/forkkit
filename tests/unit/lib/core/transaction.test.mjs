import assert from "node:assert/strict";
import test from "node:test";

import { withTransaction } from "../../../../lib/core/transaction.mjs";

function createPool({ failOnQuery } = {}) {
  const calls = [];
  let released = false;

  const client = {
    async query(statement) {
      calls.push(statement);

      if (statement === failOnQuery) {
        throw new Error(`query failed: ${statement}`);
      }

      return { rows: [] };
    },
    release() {
      released = true;
    },
  };

  return {
    calls,
    client,
    get released() {
      return released;
    },
    async connect() {
      return client;
    },
  };
}

test("commits queries on the checked-out client and releases it", async () => {
  const pool = createPool();
  let actionClient;

  const result = await withTransaction(pool, async (client) => {
    actionClient = client;
    await client.query("SELECT 1");
    return "created";
  });

  assert.equal(actionClient, pool.client);
  assert.equal(result, "created");
  assert.deepEqual(pool.calls, ["BEGIN", "SELECT 1", "COMMIT"]);
  assert.equal(pool.released, true);
});

test("rolls back failed actions on the same client and releases it", async () => {
  const pool = createPool();

  await assert.rejects(
    withTransaction(pool, async (client) => {
      await client.query("INSERT");
      throw new Error("create failed");
    }),
    /create failed/,
  );

  assert.deepEqual(pool.calls, ["BEGIN", "INSERT", "ROLLBACK"]);
  assert.equal(pool.released, true);
});

test("releases the client when beginning a transaction fails", async () => {
  const pool = createPool({ failOnQuery: "BEGIN" });

  await assert.rejects(
    withTransaction(pool, async () => {
      assert.fail("transaction action must not run");
    }),
    /query failed: BEGIN/,
  );

  assert.deepEqual(pool.calls, ["BEGIN"]);
  assert.equal(pool.released, true);
});
