import assert from "node:assert/strict";
import test from "node:test";

import { matchRows } from "../../../../../lib/catalog/import/match.mjs";

const products = [
  { id: "1", name: "Paneer Tikka (Half)" },
  { id: "2", name: "Green Tea", barcode: "890" },
];

test("matches by barcode first, then by name ignoring case and punctuation", () => {
  const [byName, byBarcode, none] = matchRows(
    [{ name: "paneer  tikka - half" }, { name: "Other", barcode: "890" }, { name: "Coffee" }],
    products,
  );

  assert.equal(byName.product.id, "1");
  assert.equal(byBarcode.product.id, "2");
  assert.equal(none.product, null);
});

test("flags a name repeated within the file", () => {
  const matches = matchRows([{ name: "Lassi" }, { name: "lassi" }], products);
  assert.deepEqual(matches.map((match) => match.repeated), [false, true]);
});
