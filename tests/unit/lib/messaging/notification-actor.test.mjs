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

import { isForAnotherUser } from "../../../../lib/messaging/notification-actor.js";

test("an assignment is for the assignee alone", () => {
  const notification = { meta: { assignedTo: "ravi" } };

  assert.equal(isForAnotherUser(notification, "ravi"), false);
  assert.equal(isForAnotherUser(notification, "asha"), true);
  assert.equal(isForAnotherUser(notification, undefined), true);
});

test("an ordinary notification is not for one person", () => {
  assert.equal(isForAnotherUser({ meta: { customer: "Meena" } }, "asha"), false);
  assert.equal(isForAnotherUser({}, "asha"), false);
  assert.equal(isForAnotherUser(null, "asha"), false);
});
