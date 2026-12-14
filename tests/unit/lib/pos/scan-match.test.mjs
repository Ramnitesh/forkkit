import test from "node:test";
import assert from "node:assert/strict";
import {
  findProductByCode,
  productMatchesCode,
} from "../../../../lib/pos/scan-match.mjs";

const shortSku = { id: "p-cake", name: "Cake", sku: "456" };
const exactBarcode = {
  id: "p-biscuit",
  name: "Biscuits",
  barcode: "8901234567890",
};

test("an exact barcode wins over an earlier partial match", () => {
  const found = findProductByCode([shortSku, exactBarcode], "8901234567890");
  assert.equal(found, exactBarcode);
});

test("exact SKU and id also win, ignoring case and spaces", () => {
  const longer = { id: "p-long", sku: "TEA-LARGE" };
  const tea = { id: "p-tea", sku: "tea" };
  assert.equal(findProductByCode([longer, tea], " TEA "), tea);
  assert.equal(findProductByCode([{ id: "p-tea-2" }, tea], "P-TEA"), tea);
});

test("a partial code still finds a product when nothing matches exactly", () => {
  assert.equal(findProductByCode([shortSku, exactBarcode], "89012345"), exactBarcode);
});

test("blank or unknown codes find nothing", () => {
  assert.equal(findProductByCode([shortSku], "  "), undefined);
  assert.equal(findProductByCode([shortSku], "zz"), undefined);
  assert.equal(productMatchesCode(shortSku, ""), false);
});
