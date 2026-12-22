import test from "node:test";
import assert from "node:assert/strict";
import { isOwnAction } from "../../../../lib/messaging/notification-actor.js";

test("the person who caused a notification is not alerted about it", () => {
  const payment = { meta: { actorUserId: "u1", amount: 500 } };
  assert.equal(isOwnAction(payment, "u1"), true);
  assert.equal(isOwnAction(payment, "u2"), false);
});

test("a notification with no actor, or a visitor with no id, is announced to everyone", () => {
  assert.equal(isOwnAction({ meta: { amount: 500 } }, "u1"), false);
  assert.equal(isOwnAction({ meta: null }, "u1"), false);
  assert.equal(isOwnAction({ meta: { actorUserId: "u1" } }, null), false);
  assert.equal(isOwnAction(undefined, "u1"), false);
});
