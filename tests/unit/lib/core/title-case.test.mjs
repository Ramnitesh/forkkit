import test from "node:test";
import assert from "node:assert/strict";
import { looksLikeTitle, titleChildren, toTitleCase } from "../../../../lib/core/title-case.mjs";

test("every word is capitalised except small joining words", () => {
  assert.equal(toTitleCase("collect payment"), "Collect Payment");
  assert.equal(toTitleCase("date and time"), "Date and Time");
  assert.equal(toTitleCase("orders & delivery"), "Orders & Delivery");
  assert.equal(toTitleCase("scan or enter barcode"), "Scan or Enter Barcode");
});

test("from and with stay lower case", () => {
  assert.equal(toTitleCase("run from one account with ease"), "Run from One Account with Ease");
});

test("the first and last words are always capitalised", () => {
  assert.equal(toTitleCase("the end of the"), "The End of The");
  assert.equal(toTitleCase("what to look for"), "What to Look For");
});

test("words that are already styled are kept", () => {
  assert.equal(toTitleCase("choose UPI app"), "Choose UPI App");
  assert.equal(toTitleCase("iPhone case"), "iPhone Case");
  assert.equal(toTitleCase("catalog 250 items"), "Catalog 250 Items");
  assert.equal(toTitleCase("email a@b.com now"), "Email a@b.com Now");
});

test("hyphenated words and text after a colon", () => {
  assert.equal(toTitleCase("dine-in orders"), "Dine-In Orders");
  assert.equal(toTitleCase("multi-outlet"), "Multi-Outlet");
  assert.equal(toTitleCase("step one: add the items"), "Step One: Add the Items");
});

test("non-text and empty values pass through", () => {
  assert.equal(toTitleCase(""), "");
  assert.equal(toTitleCase(undefined), undefined);
  assert.equal(toTitleCase("What’s included"), "What’s Included");
});

test("children lists only change their text, and keep the end open", () => {
  const element = { type: "span" };

  assert.deepEqual(titleChildren(["add ", element, " to bill"]), ["Add ", element, " to Bill"]);
  assert.equal(titleChildren("held items"), "Held Items");
  assert.equal(titleChildren(element), element);
});

test("sentences and long text are not titles", () => {
  assert.equal(looksLikeTitle("Recent orders"), true);
  assert.equal(looksLikeTitle("Run your business from one place."), false);
  assert.equal(looksLikeTitle("x".repeat(80)), false);
  assert.equal(looksLikeTitle("Total {count}"), false);
});
