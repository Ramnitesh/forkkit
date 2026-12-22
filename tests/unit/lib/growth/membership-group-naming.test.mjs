import assert from "node:assert/strict";
import { test } from "node:test";
import { generatedGroupName, postfixedGroupName } from "../../../../lib/growth/membership-group-naming.js";

const takenIn = (names) => async (candidate) => names.includes(candidate);

test("an existing group's name gets the first free number after it", async () => {
  assert.equal(await postfixedGroupName("Sana Family", takenIn([])), "Sana Family (2)");
  assert.equal(await postfixedGroupName("Sana Family", takenIn(["Sana Family (2)", "Sana Family (3)"])), "Sana Family (4)");
});

test("a generated name carries the plan and a number, skipping names in use", async () => {
  assert.equal(await generatedGroupName("Family Plan", 6, takenIn([])), "GRP-FAMILY-PLAN-0007");
  assert.equal(await generatedGroupName("Family Plan", 6, takenIn(["GRP-FAMILY-PLAN-0007"])), "GRP-FAMILY-PLAN-0008");
  assert.equal(await generatedGroupName("", 0, takenIn([])), "GRP-0001");
});
