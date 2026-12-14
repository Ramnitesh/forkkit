/**
 * Shared shape for the details a guest picks before a hotel/resource stay:
 * dates, guests, room count and the actual rooms chosen.
 *
 * The values travel from the premium hotel search into /booking, get stored
 * on the booking's customer snapshot, and are read back on the account, the
 * business order view and the POS rail. Keeping one normalizer means those
 * screens cannot disagree about what the guest asked for.
 */

import { formatTimeShort, resolveStayTimes } from "@/lib/business/business-hours.js";
import { getIndustryGroup } from "@/lib/business/industry-setup.js";

const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;

function cleanDate(value) {
  const date = String(value || "");

  return DATE_VALUE.test(date) ? date : null;
}

function positiveInteger(value, fallback = null) {
  const number = Number(value);

  return Number.isFinite(number) && number > 0 ? Math.round(number) : fallback;
}

function cleanText(value) {
  const text = String(value || "").trim();

  return text || null;
}

/** `{ [resourceId]: count }`, also accepting `[{ id, quantity }]`. */
function normalizeResourceQuantities(value) {
  const quantities = {};

  const add = (rawId, rawQuantity) => {
    const id = cleanText(rawId);
    const quantity = Math.trunc(Number(rawQuantity));

    if (!id || !Number.isFinite(quantity) || quantity < 1) return;

    quantities[id] = (quantities[id] || 0) + quantity;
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

  return quantities;
}

/** True for a Spaces & Accommodation business using the hotel layout. */
export function isStayBusiness(tenant) {
  const template = String(tenant?.template || "").toLowerCase();

  return (
    template === "hotel" ||
    template === "guest-house" ||
    getIndustryGroup(tenant?.industry) === "spaces"
  );
}

/**
 * Normalize a stay detail payload. Accepts both the camelCase booking payload
 * and the snake-ish values stored on older rows.
 */
export function normalizeStayDetails(value) {
  const source = value && typeof value === "object" ? value : {};
  const checkIn = cleanDate(source.checkIn || source.date);
  const checkOut = cleanDate(source.checkOut);
  const times = resolveStayTimes(source);

  let nights = positiveInteger(source.nights);

  if (!nights && checkIn && checkOut) {
    const difference =
      (new Date(`${checkOut}T00:00:00`).getTime() -
        new Date(`${checkIn}T00:00:00`).getTime()) /
      86400000;

    if (Number.isFinite(difference) && difference > 0) {
      nights = Math.round(difference);
    }
  }

  const resourceQuantities = normalizeResourceQuantities(
    source.resourceQuantities,
  );

  const resourceIds = [
    ...(Array.isArray(source.resourceIds)
      ? source.resourceIds.map(cleanText).filter(Boolean)
      : source.resourceId
        ? [String(source.resourceId)]
        : []),
    ...Object.keys(resourceQuantities),
  ];

  const resourceNames = Array.isArray(source.resourceNames)
    ? source.resourceNames.map(cleanText).filter(Boolean)
    : source.resourceName
      ? [String(source.resourceName)]
      : [];

  const totalUnits = Object.values(resourceQuantities).reduce(
    (sum, quantity) => sum + quantity,
    0,
  );

  return {
    checkIn,
    checkOut,
    nights,
    guests: positiveInteger(source.guests),
    rooms: positiveInteger(
      source.rooms ?? source.roomsCount ?? source.roomCount,
      totalUnits || resourceIds.length || null,
    ),
    resourceIds: [...new Set(resourceIds)],
    resourceNames: [...new Set(resourceNames)],
    resourceQuantities,
    checkInTime: times.checkIn,
    checkOutTime: times.checkOut,
  };
}

/**
 * True when a record actually describes a stay. Used to keep hotel details
 * off ordinary tables/appointments, which also carry a scheduledAt date.
 */
export function hasStayDetails(order) {
  const customer = order?.customer || {};
  const saved = customer.stay || {};

  return Boolean(
    saved.checkIn ||
      saved.checkOut ||
      saved.nights ||
      saved.rooms ||
      saved.resourceQuantities ||
      (Array.isArray(saved.resourceIds) && saved.resourceIds.length > 0) ||
      order?.checkOut ||
      Number(order?.nights) > 0,
  );
}

/** Pull the stored stay details off an order/customer snapshot. */
export function stayDetailsFromOrder(order) {
  const customer = order?.customer || {};
  const saved = customer.stay || {};

  return normalizeStayDetails({
    ...saved,
    checkIn:
      saved.checkIn ||
      (order?.scheduledAt ? String(order.scheduledAt).slice(0, 10) : null),
    checkOut: order?.checkOut || saved.checkOut,
    nights: order?.nights ?? saved.nights,
    guests: customer.guests ?? saved.guests,
    resourceId: saved.resourceId || order?.resourceId,
    resourceIds:
      saved.resourceIds ||
      order?.resourceIds ||
      (order?.resourceId ? [order.resourceId] : []),
    resourceNames:
      saved.resourceNames || (saved.resourceName ? [saved.resourceName] : []),
    resourceQuantities: saved.resourceQuantities,
  });
}

/** Human-readable one line, used by account, business and POS views. */
export function formatStaySummary(details, { includeTimes = false } = {}) {
  const stay = normalizeStayDetails(details);

  const parts = [];

  if (stay.checkIn) parts.push(`In ${stay.checkIn}`);
  if (stay.checkOut) parts.push(`Out ${stay.checkOut}`);
  if (stay.nights) parts.push(`${stay.nights} night${stay.nights === 1 ? "" : "s"}`);
  if (stay.guests) parts.push(`${stay.guests} guest${stay.guests === 1 ? "" : "s"}`);
  if (stay.rooms) parts.push(`${stay.rooms} room${stay.rooms === 1 ? "" : "s"}`);
  if (stay.resourceNames.length) {
    const names = stay.resourceNames.map((name, index) => {
      const id = stay.resourceIds[index];
      const quantity = id ? stay.resourceQuantities[id] : 0;

      return quantity > 1 ? `${name} × ${quantity}` : name;
    });

    parts.push(names.join(", "));
  }

  /*
   * Dates and times alone also describe ordinary appointments, so only add
   * the property check-in/out times when the record really is a stay.
   */
  const stayLike = Boolean(
    stay.checkOut || stay.nights || stay.rooms || stay.resourceNames.length,
  );

  if (includeTimes && stayLike) {
    if (stay.checkInTime) parts.push(`check-in ${formatTimeShort(stay.checkInTime)}`);
    if (stay.checkOutTime) parts.push(`check-out ${formatTimeShort(stay.checkOutTime)}`);
  }

  return parts.join(" · ");
}
