import assert from "node:assert/strict";
import test from "node:test";

import { assignmentRecipient } from "../../../../lib/orders/update/assignment-alert.js";

const call = (overrides) =>
  assignmentRecipient({
    before: { assignedStaffId: "asha" },
    updatedOrder: { assignedStaffId: "ravi" },
    actorUserId: "owner",
    ...overrides,
  });

test("the new assignee is alerted when someone else hands them the bill", () => {
  assert.equal(call({}), "ravi");
});

test("nobody is alerted when the assignee did not change", () => {
  assert.equal(call({ updatedOrder: { assignedStaffId: "asha" } }), null);
});

test("assigning a bill to yourself alerts nobody", () => {
  assert.equal(call({ actorUserId: "ravi" }), null);
});

test("the owner taking a bill when it closes is not an alert", () => {
  assert.equal(call({ updatedOrder: { assignedStaffId: "owner" }, actorUserId: "asha", closedToOwner: true }), null);
});

test("removing the assignee alerts nobody", () => {
  assert.equal(call({ updatedOrder: { assignedStaffId: null } }), null);
});

test("a first assignment on an unassigned bill alerts the new assignee", () => {
  assert.equal(call({ before: { assignedStaffId: null } }), "ravi");
  assert.equal(call({ before: null }), "ravi");
});
