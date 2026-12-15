/*
 * Turns the text of a menu or price list (from OCR or a PDF) into import rows.
 * These are rules of thumb, so every row is reviewed before it is saved.
 */
import { emptyRow } from "./rows.mjs";

/* OCR often reads "₹" as another currency sign. */
const CURRENCY = "(?:[₹¥€£¢₨%]|rs\\.?|inr|mrp|\\$)";

/* A price at the end of a line, with whatever separates it from what is before. */
const TRAILING_PRICE = new RegExp(
  `(^|[\\s.:|…_\\-–—/=]+)(?:${CURRENCY}\\s*[:.]?\\s*)?(\\d{1,3}(?:,\\d{2,3})+|\\d{1,6})(\\.\\d{1,2})?\\s*(?:/-|/=)?\\s*$`,
  "i",
);

const SIZE_WORDS = ["half", "full", "quarter", "small", "medium", "large", "regular", "family", "s", "m", "l"];

const NOT_A_HEADING = /^(menu|price ?list|rate ?card|our menu)$/i;
const COLUMN_HEADING = /^(s\.? ?no|sr\.? ?no|item|name|particulars|product)\b.*\b(price|rate|mrp|amount)\b/i;
const CONTACT_LINE = /(\d[\s-]?){7,}|www\.|@|\b(gstin|phone|mobile|mob\.|fssai|address|thank ?you)\b/i;

function cleanLine(line) {
  return String(line || "")
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}\p{N}₹]+/u, "")
    .replace(/^(?:\d{1,3}[.)]\s+|\d\s+(?=\p{Lu}{3}))/u, "")
    .trim();
}

const tidy = (value) => value.replace(/[\s.:|…_\-–—/=]+$/, "").trim();

/* A name in capitals, then its ingredients: "BELLINI Vodka, Sparkling Wine". */
const CAPITALS_THEN_TEXT =
  /^((?:[\p{Lu}\p{N}&'’./()-]+ ){0,5}[\p{Lu}\p{N}&'’.)-]*\p{Lu}{2}[\p{Lu}\p{N}&'’.)-]*) (\p{Lu}?\p{Ll}{2}.*)$/u;

function splitDescription(value) {
  const match = CAPITALS_THEN_TEXT.exec(value);
  return match ? { name: match[1], description: tidy(match[2]) } : { name: value, description: "" };
}

/* "Half / Full" → ["Half", "Full"]; null when the line is anything else. */
function sizeHeader(line) {
  const words = line.split(/[\s/|,]+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return null;
  return words.every((word) => SIZE_WORDS.includes(word.toLowerCase())) ? words : null;
}

function splitPrices(line) {
  let rest = line;
  const prices = [];
  const separators = [];

  while (prices.length < 4) {
    const match = TRAILING_PRICE.exec(rest);
    if (!match) break;
    prices.unshift(`${match[2].replace(/,/g, "")}${match[3] || ""}`);
    separators.unshift(match[1]);
    rest = rest.slice(0, match.index);
  }

  return { name: tidy(rest), prices, separators };
}

function isHeading(line) {
  /* A line with a longer number is an item whose price was not understood. */
  if (line.length > 40 || line.split(" ").length > 5 || /\d{2,}/.test(line)) return false;
  return /\p{L}{3}/u.test(line) && !/[.,;]$/.test(line);
}

export function parseMenuText(source) {
  const rows = [];
  let category = "";
  let sizes = null;
  let lastItems = [];

  for (const raw of String(source || "").split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line || CONTACT_LINE.test(line) || COLUMN_HEADING.test(line)) continue;

    const header = sizeHeader(line);
    if (header) {
      sizes = header;
      continue;
    }

    let { name, prices, separators } = splitPrices(line);

    if (prices.length && !/\p{L}{2}/u.test(name)) continue;

    if (!prices.length) {
      const item = splitDescription(line);

      if (item.description.length >= 15 && item.description.includes(",")) {
        /* An item whose price could not be read is kept for the reviewer to fill in. */
        lastItems = [emptyRow({ ...item, category })];
        rows.push(...lastItems);
      } else if (isHeading(line)) {
        const title = tidy(line);
        if (!NOT_A_HEADING.test(title)) {
          category = title;
          sizes = null;
          lastItems = [];
        }
      } else if (lastItems.length && /\p{L}{3}/u.test(line)) {
        for (const item of lastItems) item.description = `${item.description} ${line}`.trim();
      }
      continue;
    }

    /*
     * Several numbers are separate size prices only when a heading says so or
     * they are written "120/200". Otherwise the earlier ones are part of the
     * name, as in "Chicken 65 180".
     */
    const sized = prices.length > 1 && (sizes || separators.slice(1).every((part) => /[/|]/.test(part)));
    if (prices.length > 1 && !sized) {
      name = tidy(line.slice(0, TRAILING_PRICE.exec(line).index));
      prices = prices.slice(-1);
    }

    lastItems = prices
      .map((price, index) => {
        const size = prices.length > 1 ? sizes?.[index] || `Option ${index + 1}` : "";
        const item = splitDescription(name);
        return emptyRow({ ...item, name: size ? `${item.name} (${size})` : item.name, category, price });
      })
      .filter((row) => Number(row.price) > 0);

    rows.push(...lastItems);
  }

  return rows;
}

/**
 * Lines of one PDF page from its positioned text pieces. A wide gap after a
 * price starts a new line, so two columns of a menu are not read as one item.
 */
export function linesFromPdfItems(items) {
  const pieces = (items || [])
    .filter((item) => String(item.str || "").trim())
    .map((item) => ({
      text: item.str,
      x: item.transform[4],
      y: item.transform[5],
      width: item.width || 0,
      height: item.height || Math.abs(item.transform[3]) || 10,
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lines = [];
  for (const piece of pieces) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.y - piece.y) <= piece.height / 2) line.pieces.push(piece);
    else lines.push({ y: piece.y, pieces: [piece] });
  }

  return lines.flatMap((line) => {
    const parts = [""];
    let end = null;

    for (const piece of line.pieces.sort((a, b) => a.x - b.x)) {
      const gap = end === null ? 0 : piece.x - end;
      const current = parts[parts.length - 1];

      if (gap > piece.height * 3 && /\d(\/-)?\s*$/.test(current) && /^\s*\p{L}{3}/u.test(piece.text)) {
        parts.push(piece.text);
      } else {
        parts[parts.length - 1] = current + (gap > 1 ? " " : "") + piece.text;
      }
      end = piece.x + piece.width;
    }

    return parts.map((part) => part.replace(/\s+/g, " ").trim());
  });
}
