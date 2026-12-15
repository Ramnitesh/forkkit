import test from "node:test";
import assert from "node:assert/strict";
import { withDisplayName, withDisplayNames } from "../../../../lib/catalog/display-names.js";

test("a name saved in lower case is shown in title case", () => {
  assert.equal(withDisplayName({ id: "1", name: "chicken biryani" }).name, "Chicken Biryani");
  assert.equal(withDisplayName({ id: "2", name: "tea with milk" }).name, "Tea with Milk");
});

test("a name already in title case is returned as the same row", () => {
  const row = { id: "3", name: "Chicken Biryani" };

  assert.equal(withDisplayName(row), row);
});

test("rows without a name, and non-lists, pass through", () => {
  assert.deepEqual(withDisplayName({ id: "4" }), { id: "4" });
  assert.equal(withDisplayName(null), null);
  assert.equal(withDisplayNames(undefined), undefined);
  assert.deepEqual(withDisplayNames([{ name: "cold coffee" }]), [{ name: "Cold Coffee" }]);
});

test("a name typed wholly in capitals is fixed, but acronyms are kept", async () => {
  const { catalogName } = await import("../../../../lib/catalog/display-names.js");

  assert.equal(catalogName("T CAT"), "T Cat");
  assert.equal(catalogName("MAIN COURSE"), "Main Course");
  assert.equal(catalogName("KFC"), "KFC");
  assert.equal(catalogName("KFC chicken"), "KFC Chicken");
});
