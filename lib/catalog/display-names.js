/*
 * Product and category names as the screens show them: in title case, even
 * when they were saved in lower case. Display only - the stored name is not
 * changed. Applied where the server hands catalog rows to a screen, so every
 * storefront, POS and business page shows the same name.
 */
import { toTitleCase } from "../core/title-case.mjs";

/*
 * A catalog name in title case. A name typed wholly in capitals with two or
 * more words ("T CAT") is shouting, not acronyms, so it is lower-cased first;
 * a single word ("KFC") or a mixed name ("KFC Chicken") keeps its capitals.
 */
export function catalogName(value) {
  const text = String(value ?? "").trim();
  const shouting = !/[a-z]/.test(text) && /[A-Z]/.test(text) && text.split(/\s+/).length >= 2;

  return toTitleCase(shouting ? text.toLowerCase() : text);
}

/** The row with its name in title case. Rows without a name pass through. */
export function withDisplayName(row) {
  if (!row || typeof row.name !== "string") return row;

  const name = catalogName(row.name);

  return name === row.name ? row : { ...row, name };
}

export const withDisplayNames = (rows) => (Array.isArray(rows) ? rows.map(withDisplayName) : rows);
