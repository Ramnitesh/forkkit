import assert from "node:assert/strict";
import test from "node:test";

import { linesFromPdfItems, parseMenuText } from "../../../../../lib/catalog/import/text-rows.mjs";

const simple = (rows) => rows.map((row) => [row.category, row.name, row.price]);

test("reads headings as categories and trailing numbers as prices", () => {
  const rows = parseMenuText(`
    MENU
    Starters
    1. Paneer Tikka ........ ₹180
    Chicken 65 220/-
    Served with mint chutney and onion rings
    Drinks
    Cold Coffee Rs. 1,020
    Call us: 98765 43210
  `);

  assert.deepEqual(simple(rows), [
    ["Starters", "Paneer Tikka", "180"],
    ["Starters", "Chicken 65", "220"],
    ["Drinks", "Cold Coffee", "1020"],
  ]);
  assert.equal(rows[1].description, "Served with mint chutney and onion rings");
});

test("a rupee sign misread by OCR still gives a price", () => {
  assert.deepEqual(simple(parseMenuText("Starters\nPaneer Tikka ........ ¥180\nSoup ....... 9O")), [
    ["Starters", "Paneer Tikka", "180"],
  ]);
});

test("separates a capitals name from its ingredients, and keeps an unread price", () => {
  const rows = parseMenuText(
    "/ BELLINI Vodka, Sparkling Wine, Sugar 350\n4 DIRTY ASHTRAY Tequila, Vodka, White Rum, Lemonade NS",
  );

  assert.deepEqual(simple(rows), [
    ["", "BELLINI", "350"],
    ["", "DIRTY ASHTRAY", ""],
  ]);
  assert.equal(rows[0].description, "Vodka, Sparkling Wine, Sugar");
});

test("splits size prices into one row each", () => {
  assert.deepEqual(simple(parseMenuText("Curries\nHalf / Full\nDal Makhani 120 200")), [
    ["Curries", "Dal Makhani (Half)", "120"],
    ["Curries", "Dal Makhani (Full)", "200"],
  ]);
  assert.deepEqual(simple(parseMenuText("Lassi 40/70")), [
    ["", "Lassi (Option 1)", "40"],
    ["", "Lassi (Option 2)", "70"],
  ]);
});

test("a number inside a name is not a second price", () => {
  assert.deepEqual(simple(parseMenuText("Chicken 65 180")), [["", "Chicken 65", "180"]]);
});

test("two PDF columns on one line become two lines", () => {
  const piece = (str, x, width) => ({ str, width, height: 10, transform: [10, 0, 0, 10, x, 700] });
  const lines = linesFromPdfItems([
    piece("Idli", 0, 20),
    piece("40", 100, 12),
    piece("Dosa", 300, 26),
    piece("60", 400, 12),
  ]);

  assert.deepEqual(lines, ["Idli 40", "Dosa 60"]);
});
