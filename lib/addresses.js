/**
 * Saved customer addresses.
 *
 * `customers.addresses` started life as a bare JSONB array of strings - a
 * single line of text per entry, with the first one implicitly acting as "the"
 * address and no way to mark a favourite. That shape is still out there in
 * production rows, and old clients still POST it (see the cart's prefill and
 * `app/api/(private)/customer/me`), so every read has to accept both.
 *
 * This module is the single normalizer. It is deliberately dependency-free so
 * it can run on the server (before a write, or on the way out of an API
 * response) and in the browser (before rendering) without pulling in React.
 *
 * The canonical shape is:
 *
 *   { id, label, line, isDefault, latitude?, longitude? }
 *
 * `id` is stable for the lifetime of an entry so the account screen can edit
 * and delete a specific row; `label` is a short nickname ("Home", "Office");
 * `line` is the full address text; and exactly one entry carries `isDefault`.
 */

const MAX_ADDRESSES = 10;

const MAX_LINE = 500;

const MAX_LABEL = 40;

const cleanText = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * A fresh, collision-resistant id for a new address.
 *
 * Only ever used in the browser (or when an address without an id is saved),
 * so `Date.now`/`Math.random` are enough - these are labels, not credentials.
 */
export function newAddressId() {
  return `addr_${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/**
 * Coerce anything the database or an old client might hold into the canonical
 * list shape.
 *
 * Handles: `null`, a legacy string array, a mixed array, a single legacy
 * string, and already-canonical objects. Blank entries are dropped, ids are
 * de-duplicated, and exactly one default is guaranteed when the list is
 * non-empty.
 */
export function normalizeAddresses(value) {
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string" && value.trim()
      ? [value.trim()]
      : [];

  const seen = new Set();

  const list = [];

  raw.forEach((entry, index) => {
    let line = "";
    let label = "";
    let id = "";
    let isDefault = false;
    let coordinates = null;

    if (typeof entry === "string") {
      line = entry.trim();
    } else if (entry && typeof entry === "object") {
      line = cleanText(entry.line || entry.address);
      label = cleanText(entry.label);
      id = cleanText(entry.id);
      isDefault = Boolean(entry.isDefault);

      const latitude = Number(entry.latitude);
      const longitude = Number(entry.longitude);

      if (
        entry.latitude !== null &&
        entry.latitude !== undefined &&
        entry.latitude !== "" &&
        entry.longitude !== null &&
        entry.longitude !== undefined &&
        entry.longitude !== "" &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
      ) {
        coordinates = { latitude, longitude };
      }
    }

    if (!line) return;

    /*
     * A legacy string (or an object saved before ids existed) keeps a stable,
     * index-derived id rather than a fresh random one. A random id would change
     * on every read, so the account screen could never target the row it had
     * just listed.
     */
    let resolvedId = id || `addr-legacy-${index}`;

    while (seen.has(resolvedId)) resolvedId = newAddressId();

    seen.add(resolvedId);

    list.push({
      id: resolvedId,
      label: label.slice(0, MAX_LABEL),
      line: line.slice(0, MAX_LINE),
      isDefault,
      ...(coordinates || {}),
    });
  });

  const capped = list.slice(0, MAX_ADDRESSES);

  if (capped.length && !capped.some((address) => address.isDefault)) {
    capped[0].isDefault = true;
  }

  let defaultSeen = false;

  for (const address of capped) {
    if (!address.isDefault) continue;

    if (defaultSeen) address.isDefault = false;
    else defaultSeen = true;
  }

  return capped;
}

/**
 * The address a checkout should start from: the marked default, or the first
 * saved one when nothing is marked. Null when there are none.
 */
export function getDefaultAddress(value) {
  const list = normalizeAddresses(value);

  return list.find((address) => address.isDefault) || list[0] || null;
}

/**
 * A short form for tight chrome - the navbar's "Deliver to" line. Truncates on
 * a word boundary where it can, falling back to a hard cut for a single long
 * unbroken token.
 */
export function shortAddress(line, max = 36) {
  const text = cleanText(line);

  if (text.length <= max) return text;

  const cut = text.slice(0, max);

  const lastSpace = cut.lastIndexOf(" ");

  const trimmed = lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut;

  return `${trimmed.trimEnd()}…`;
}
