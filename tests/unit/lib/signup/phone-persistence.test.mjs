import assert from "node:assert/strict";
import test from "node:test";

import { persistPhoneSignup } from "../../../../lib/signup/phone-persistence.mjs";

function createPool({ failOn } = {}) {
  const calls = [];
  let released = false;
  const client = {
    async query(statement, values) {
      calls.push({ statement, values });
      if (failOn && statement.includes(failOn)) {
        throw new Error(`query failed: ${failOn}`);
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

function signupInput(pool) {
  return {
    pool,
    tenantValues: Array.from({ length: 25 }, (_, index) => `tenant-${index}`),
    userValues: Array.from({ length: 8 }, (_, index) => `user-${index}`),
    createCatalog: (client) => client.query("INSERT INTO categories"),
    seedResources: (client) => client.query("INSERT INTO resources"),
  };
}

test("phone signup persists tenant, starter data, and owner atomically", async () => {
  const pool = createPool();

  await persistPhoneSignup(signupInput(pool));

  assert.deepEqual(
    pool.calls.map(({ statement }) =>
      statement === "BEGIN" || statement === "COMMIT"
        ? statement
        : statement.match(/INSERT INTO [a-z]+/)[0],
    ),
    [
      "BEGIN",
      "INSERT INTO tenants",
      "INSERT INTO categories",
      "INSERT INTO resources",
      "INSERT INTO users",
      "COMMIT",
    ],
  );
  assert.equal(pool.calls[1].values.length, 25);
  assert.equal(pool.calls[4].values.length, 8);
  assert.equal(pool.released, true);
});

test("phone signup rolls back tenant and starter data when owner insert fails", async () => {
  const pool = createPool({ failOn: "INSERT INTO users" });

  await assert.rejects(
    persistPhoneSignup(signupInput(pool)),
    /query failed: INSERT INTO users/,
  );

  assert.equal(pool.calls[0].statement, "BEGIN");
  assert.match(pool.calls[1].statement, /INSERT INTO tenants/);
  assert.equal(pool.calls.at(-1).statement, "ROLLBACK");
  assert.equal(
    pool.calls.some(({ statement }) => statement === "COMMIT"),
    false,
  );
  assert.equal(pool.released, true);
});

test("phone signup omits guessed starter catalog for custom industries", async () => {
  const pool = createPool();
  const input = signupInput(pool);
  input.createCatalog = null;

  await persistPhoneSignup(input);

  assert.equal(
    pool.calls.some(({ statement }) => statement.includes("categories")),
    false,
  );
});
