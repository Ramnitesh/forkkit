import assert from "node:assert/strict";
import test from "node:test";
import { moveStoredBusinessToken, storeBusinessSession } from "../../../../lib/auth/business-session.js";

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: (key) => store.delete(key),
};

const calls = [];
const answer = (status, during) => {
  globalThis.fetch = async (url) => {
    calls.push(url);
    during?.();
    return new Response("{}", { status });
  };
};

test("a stored token is replaced only once the cookie holds it", async () => {
  store.set("indocia-token", "old.jwt.token");

  answer(503);
  await moveStoredBusinessToken();
  assert.equal(store.get("indocia-token"), "old.jwt.token");

  answer(200);
  await moveStoredBusinessToken();
  assert.equal(store.get("indocia-token"), "cookie");

  calls.length = 0;
  await moveStoredBusinessToken();
  assert.deepEqual(calls, []);
});

test("signing out while the move is in flight stays signed out", async () => {
  store.set("indocia-token", "old.jwt.token");
  answer(200, () => store.delete("indocia-token"));
  await moveStoredBusinessToken();
  assert.equal(store.has("indocia-token"), false);

  storeBusinessSession();
  assert.equal(store.get("indocia-token"), "cookie");
});
