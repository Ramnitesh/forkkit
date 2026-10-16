/**
 * Product badge helpers.
 *
 * Badges arrive from several places (owner form, POST/PUT APIs, bulk import,
 * seeds) and historically were persisted exactly as sent — so a product could
 * end up with `[]`, `[""]`, `["", " "]` or duplicates, and every render site
 * relied on truthiness (`p.badges &&`) that treats an empty array as "has
 * badges".
 *
 * `normalizeBadges` is the single writer-side sanitizer (apply at the API
 * boundary); `badgeList` is the read-side helper for render sites. Both return
 * a clean, de-duplicated, trimmed array (never null/undefined) so callers can
 * simply check `.length`.
 */

const MAX_BADGES = 4;
const MAX_BADGE_LENGTH = 24;

export function normalizeBadges(value) {
  let list = value;

  if (typeof list === "string") {
    list = list.split(",");
  }

  if (!Array.isArray(list)) return [];

  const seen = new Set();
  const out = [];

  for (const raw of list) {
    if (raw === null || raw === undefined) continue;

    const label = String(raw).trim();

    if (!label) continue;

    const key = label.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    out.push(label.slice(0, MAX_BADGE_LENGTH));

    if (out.length >= MAX_BADGES) break;
  }

  return out;
}

/** Read-side alias — semantically "give me the clean list for this value". */
export const badgeList = normalizeBadges;
