export function parsePositiveInt(value) {
  const number = Number(value);

  return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
}

/*
 * `?resourceQuantities=room-a:2,room-b:1` comes from room cards that already
 * know how many units the guest wants. A plain `?quantity=2` applies that
 * count to every linked resource id.
 */
export function parseResourceQuantities(rawValue, ids, fallback = 1) {
  const parsed = {};

  for (const part of String(rawValue || "").split(",")) {
    const separator = part.lastIndexOf(":");

    if (separator < 1) continue;

    const id = part.slice(0, separator).trim();
    const quantity = parsePositiveInt(part.slice(separator + 1));

    if (id && quantity) parsed[id] = quantity;
  }

  for (const id of ids) {
    if (!parsed[id]) parsed[id] = fallback;
  }

  return parsed;
}

/* Canonical `{ [resourceId]: quantity }`, dropping zero/negative entries. */
export function normalizeQuantityMap(value) {
  const map = {};

  const add = (rawId, rawQuantity) => {
    const id = String(rawId || "").trim();
    const quantity = parsePositiveInt(rawQuantity);

    if (id && quantity) map[id] = quantity;
  };

  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === "object") {
        add(item.id || item.resourceId, item.quantity ?? item.qty ?? 1);
      } else {
        add(item, 1);
      }
    }
  } else if (value && typeof value === "object") {
    for (const [id, quantity] of Object.entries(value)) add(id, quantity);
  }

  return map;
}
