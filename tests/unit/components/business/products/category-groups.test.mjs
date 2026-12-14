import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryGroups } from "../../../../../components/business/products/category-groups.js";

const cats = [{ id: "a" }, { id: "empty" }, { id: "b" }, { id: "last" }];
const filtered = [
  { id: 1, categoryId: "a" },
  { id: 2, categoryId: "a" },
  { id: 3, categoryId: "b" },
  { id: 4, categoryId: "gone" },
];
const page = (start, size, showEmpty = true) =>
  categoryGroups({ cats, filtered, pageRows: filtered.slice(start, start + size), start, showEmpty }).map(
    (g) => [g.category?.id ?? null, g.rows.length, g.total],
  );

test("a category split over two pages keeps its full count on both", () => {
  assert.deepEqual(page(0, 1), [["a", 1, 2]]);
  assert.deepEqual(page(1, 1), [["a", 1, 2]]);
});

test("an empty category shows once, on the page where it falls", () => {
  assert.deepEqual(page(0, 2), [["a", 2, 2]]);
  assert.deepEqual(page(2, 1), [["empty", 0, 0], ["b", 1, 1]]);
  assert.deepEqual(page(3, 1), [["last", 0, 0], [null, 1, 1]]);
});

test("empty categories are hidden while searching or filtering", () => {
  assert.deepEqual(page(0, 10, false), [["a", 2, 2], ["b", 1, 1], [null, 1, 1]]);
});

test("a catalog with no products lists every category", () => {
  const groups = categoryGroups({ cats, filtered: [], pageRows: [], start: 0, showEmpty: true });
  assert.deepEqual(groups.map((g) => g.category.id), ["a", "empty", "b", "last"]);
});
