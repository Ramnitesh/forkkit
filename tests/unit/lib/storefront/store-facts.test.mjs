import assert from "node:assert/strict";
import test from "node:test";

import { getStoreFacts } from "../../../../lib/storefront/store-facts.js";

const byKey = (facts) => Object.fromEntries(facts.map((f) => [f.key, f]));

test("retail always lists the core terms, marking what is not offered", () => {
  const facts = getStoreFacts({}, "retail-lifestyle", { orderModes: [] });

  assert.deepEqual(
    facts.map((f) => f.key),
    ["delivery", "pickup", "cod", "online", "returns", "coupons"],
  );
  assert.ok(facts.every((f) => f.available === false));
  assert.equal(byKey(facts).cod.label, "Cash on delivery not available");
  assert.equal(byKey(facts).returns.label, "Returns not accepted");
});

test("retail reflects what the store has switched on", () => {
  const tenant = {
    paymentSettings: { cod: { enabled: true }, upi: { enabled: true, id: "a@b" } },
    returnSettings: { enabled: true, windowDays: 10 },
    enabledModules: ["coupons", "membership"],
    minOrder: 199,
  };

  const facts = byKey(
    getStoreFacts(tenant, "retail-lifestyle", { orderModes: ["pickup", "delivery"] }),
  );

  assert.equal(facts.delivery.available, true);
  assert.equal(facts.pickup.available, true);
  assert.equal(facts.cod.label, "Cash on delivery");
  assert.equal(facts.online.available, true);
  assert.equal(facts.returns.label, "10-day easy returns");
  assert.equal(facts.coupons.available, true);
  assert.equal(facts.membership.available, true);
  assert.equal(facts.minOrder.label, "Minimum order ₹199");
  assert.equal(facts.wallet, undefined);
});

test("delivery off but pickup on is reported as such", () => {
  const facts = byKey(
    getStoreFacts({}, "retail-lifestyle", { orderModes: ["pickup"] }),
  );

  assert.equal(facts.delivery.label, "Home delivery not available");
  assert.equal(facts.pickup.label, "Store pickup");
});

test("hotels list booking, payments and coupons", () => {
  const facts = getStoreFacts(
    { enabledModules: ["bookings"] },
    "spaces-accommodation",
    {},
  );

  assert.deepEqual(
    facts.map((f) => [f.key, f.available]),
    [
      ["bookings", true],
      ["online", false],
      ["coupons", false],
    ],
  );
});

test("food and service groups get their own fact lists", () => {
  const keys = (group) => getStoreFacts({}, group, {}).map((f) => f.key);

  assert.deepEqual(keys("food-beverage"), ["delivery", "pickup", "cod", "online", "coupons"]);
  assert.deepEqual(keys("beauty-personal-care"), ["bookings", "online", "coupons"]);
  assert.deepEqual(keys("local-services"), ["bookings", "delivery", "cod", "online", "coupons"]);
});
