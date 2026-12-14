import assert from "node:assert/strict";
import test from "node:test";
import {
  cookieSession,
  customerAuthHeaders,
  customerKey,
  getStoredCustomer,
  moveStoredCustomerToken,
  storeCustomerSession,
  tokenKey,
} from "../../../../lib/auth/customer-session.js";

const store = new Map();
globalThis.window = {};
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: (key) => store.delete(key),
};

const customer = { id: "c1", name: "Asha" };
const answer = (status) => {
  globalThis.fetch = async () => new Response("{}", { status });
};

test("a sign-in keeps the profile and no token", () => {
  store.clear();
  storeCustomerSession("shop", { accessToken: cookieSession(customer), customer });

  assert.equal(store.has(tokenKey("shop")), false);
  assert.deepEqual(getStoredCustomer("shop"), { token: "cookie:c1", customer });
  assert.deepEqual(customerAuthHeaders("shop", "cookie:c1"), { "X-Store-Slug": "shop" });
  assert.deepEqual(customerAuthHeaders("shop", null), {});
});

test("a token stored before the cookie still signs in until it is moved", async () => {
  store.clear();
  store.set(tokenKey("shop"), "old.jwt.token");
  store.set(customerKey("shop"), JSON.stringify(customer));
  assert.equal(
    customerAuthHeaders("shop", getStoredCustomer("shop").token).Authorization,
    "Bearer old.jwt.token",
  );

  answer(503);
  assert.equal(await moveStoredCustomerToken("shop"), false);
  assert.equal(store.has(tokenKey("shop")), true);

  answer(200);
  assert.equal(await moveStoredCustomerToken("shop"), false);
  assert.equal(store.has(tokenKey("shop")), false);
  assert.equal(getStoredCustomer("shop").token, "cookie:c1");
});

test("a token the server rejects signs the customer out", async () => {
  store.clear();
  store.set(tokenKey("shop"), "expired");
  store.set(customerKey("shop"), JSON.stringify(customer));

  answer(401);
  assert.equal(await moveStoredCustomerToken("shop"), true);
  assert.equal(getStoredCustomer("shop"), null);
});
