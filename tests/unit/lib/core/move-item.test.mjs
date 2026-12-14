import assert from "node:assert/strict";
import { test } from "node:test";
import { moveItem } from "../../../../lib/core/move-item.js";

test("moves an item forwards and backwards", () => {
  assert.deepEqual(moveItem(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
});

test("returns the same list when the move is not possible", () => {
  const list = ["a", "b"];
  assert.equal(moveItem(list, 0, 0), list);
  assert.equal(moveItem(list, 0, -1), list);
  assert.equal(moveItem(list, 1, 2), list);
});
