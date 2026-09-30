import { getDayShifts } from "../lib/business-hours.js";

/* Mirrors the slot/capacity logic in app/api/(public)/booking/availability/route.js */

function timeOfDay(value) {
  const v = String(value);

  if (/[Zz]$|[+-]\d{2}:?\d{2}$/.test(v)) {
    const parsed = new Date(v);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.getHours() * 60 + parsed.getMinutes();
  }

  const m = v.match(/^\d{4}-\d{2}-\d{2}[T ](\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function minutesToTime(m) {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function compute({ businessHours, prepTimeMins, resources, bookings, resourceId = null, date }) {
  const slotMinutes = Math.min(120, Math.max(15, Number(prepTimeMins) || 15));

  let poolIds = resources.map((r) => r.id);
  const resourceCount = poolIds.length;
  const hasResources = resourceCount > 0;

  if (resourceId) {
    if (!poolIds.includes(resourceId)) return { error: "resource not found" };
    poolIds = [resourceId];
  }

  const capacity = hasResources ? (resourceId ? 1 : resourceCount) : 1;

  const occupied = new Map();
  let unattributed = [];

  for (const b of bookings) {
    const start = timeOfDay(b.scheduledAt);
    if (start === null) continue;
    const w = { start, end: start + slotMinutes };
    if (!b.resourceId) { unattributed.push(w); continue; }
    const list = occupied.get(b.resourceId) || [];
    list.push(w);
    occupied.set(b.resourceId, list);
  }

  function bookedCount(slotStart) {
    const slotEnd = slotStart + slotMinutes;
    const overlaps = (w) => w.start < slotEnd && w.end > slotStart;

    if (!hasResources) {
      if (unattributed.some(overlaps)) return 1;
      for (const list of occupied.values()) if (list.some(overlaps)) return 1;
      return 0;
    }

    let n = 0;
    for (const id of poolIds) if ((occupied.get(id) || []).some(overlaps)) n += 1;
    return n;
  }

  const slotAvailability = {};
  const bookedSlots = [];

  for (const shift of getDayShifts(businessHours, date)) {
    const [oh, om] = shift.open.split(":").map(Number);
    const [ch, cm] = shift.close.split(":").map(Number);
    const open = oh * 60 + om;
    const close = ch * 60 + cm;
    const last = close - slotMinutes;
    for (let m = open; m <= last; m += slotMinutes) {
      const booked = bookedCount(m);
      const remaining = Math.max(0, capacity - booked);
      const available = remaining > 0;
      slotAvailability[minutesToTime(m)] = { booked, capacity, remaining, available };
      if (!available) bookedSlots.push(minutesToTime(m));
    }
  }

  return { capacity, hasResources, resourceCount, slotMinutes, bookedSlots, slotAvailability };
}

/* ------------------------------------------------------------------ */

const hours = {
  monday: { open: "12:00", close: "16:00" },
  tuesday: { open: "12:00", close: "16:00" },
  wednesday: { closed: true },
  thursday: { open: "12:00", close: "16:00" },
  friday: { open: "12:00", close: "16:00" },
  saturday: { open: "12:00", close: "16:00" },
  sunday: { open: "12:00", close: "16:00" },
};

const DATE = "2026-09-29"; // Tuesday
const resources = [{ id: "r1" }, { id: "r2" }, { id: "r3" }];

let failures = 0;
function check(name, cond, extra = "") {
  if (cond) console.log(`  PASS  ${name}`);
  else { failures++; console.log(`  FAIL  ${name} ${extra}`); }
}

console.log("\n1) No resources -> capacity 1, one booking closes the slot");
{
  const r = compute({
    businessHours: hours, prepTimeMins: 30, resources: [],
    date: DATE,
    bookings: [{ scheduledAt: `${DATE}T13:00:00`, resourceId: null }],
  });
  check("capacity is 1", r.capacity === 1);
  check("13:00 fully booked", r.slotAvailability["13:00"].available === false, JSON.stringify(r.slotAvailability["13:00"]));
  check("14:00 still open", r.slotAvailability["14:00"].available === true);
  check("bookedSlots = [13:00]", JSON.stringify(r.bookedSlots) === '["13:00"]', JSON.stringify(r.bookedSlots));
}

console.log("\n2) Three tables, ONE booked -> slot stays available with 2 left (the bug)");
{
  const r = compute({
    businessHours: hours, prepTimeMins: 30, resources, date: DATE,
    bookings: [{ scheduledAt: `${DATE}T13:00:00`, resourceId: "r1" }],
  });
  check("capacity is 3", r.capacity === 3);
  check("13:00 AVAILABLE", r.slotAvailability["13:00"].available === true);
  check("13:00 has 2 left", r.slotAvailability["13:00"].remaining === 2, JSON.stringify(r.slotAvailability["13:00"]));
  check("bookedSlots empty", r.bookedSlots.length === 0, JSON.stringify(r.bookedSlots));
}

console.log("\n3) Three tables, TWO booked -> available with 1 left");
{
  const r = compute({
    businessHours: hours, prepTimeMins: 30, resources, date: DATE,
    bookings: [
      { scheduledAt: `${DATE}T13:00:00`, resourceId: "r1" },
      { scheduledAt: `${DATE}T13:00:00`, resourceId: "r2" },
    ],
  });
  check("13:00 available", r.slotAvailability["13:00"].available === true);
  check("13:00 has 1 left", r.slotAvailability["13:00"].remaining === 1);
}

console.log("\n4) Three tables, ALL booked -> Not available");
{
  const r = compute({
    businessHours: hours, prepTimeMins: 30, resources, date: DATE,
    bookings: ["r1", "r2", "r3"].map((id) => ({ scheduledAt: `${DATE}T13:00:00`, resourceId: id })),
  });
  check("13:00 closed", r.slotAvailability["13:00"].available === false);
  check("13:00 remaining 0", r.slotAvailability["13:00"].remaining === 0);
  check("bookedSlots = [13:00]", JSON.stringify(r.bookedSlots) === '["13:00"]');
  check("14:00 untouched", r.slotAvailability["14:00"].available === true);
}

console.log("\n5) Picking one table scopes to capacity 1");
{
  const r = compute({
    businessHours: hours, prepTimeMins: 30, resources, date: DATE,
    resourceId: "r2",
    bookings: [{ scheduledAt: `${DATE}T13:00:00`, resourceId: "r1" }],
  });
  check("capacity 1", r.capacity === 1);
  check("13:00 open (r2 free)", r.slotAvailability["13:00"].available === true);

  const r2 = compute({
    businessHours: hours, prepTimeMins: 30, resources, date: DATE,
    resourceId: "r1",
    bookings: [{ scheduledAt: `${DATE}T13:00:00`, resourceId: "r1" }],
  });
  check("13:00 closed for r1", r2.slotAvailability["13:00"].available === false);
}

console.log("\n6) Unknown resourceId is rejected");
{
  const r = compute({ businessHours: hours, prepTimeMins: 30, resources, date: DATE, resourceId: "nope", bookings: [] });
  check("404", r.error === "resource not found");
}

console.log("\n7) Off-grid booking closes the overlapping slot");
{
  const r = compute({
    businessHours: hours, prepTimeMins: 30, resources, date: DATE,
    bookings: ["r1", "r2", "r3"].map((id) => ({ scheduledAt: `${DATE}T13:15:00`, resourceId: id })),
  });
  check("13:00 closed by 13:15 booking", r.slotAvailability["13:00"].available === false, JSON.stringify(r.slotAvailability["13:00"]));
}

console.log("\n8) Booking on an inactive table does not consume pool capacity");
{
  const r = compute({
    businessHours: hours, prepTimeMins: 30, resources, date: DATE,
    bookings: ["r1", "r2", "gone"].map((id) => ({ scheduledAt: `${DATE}T13:00:00`, resourceId: id })),
  });
  check("13:00 available (2 of 3 active taken)", r.slotAvailability["13:00"].available === true, JSON.stringify(r.slotAvailability["13:00"]));
}

console.log("\n9) Slot grid matches the storefront engine");
{
  const r = compute({ businessHours: hours, prepTimeMins: 30, resources, date: DATE, bookings: [] });
  // 12:00-16:00 @ 30m, last start 30m before close.
  check("8 slots for 12:00-16:00 @30m", Object.keys(r.slotAvailability).length === 8, Object.keys(r.slotAvailability).join(","));
  check("last slot is 15:30", r.slotAvailability["15:30"] !== undefined);
  check("16:00 is past close", r.slotAvailability["16:00"] === undefined);
}

console.log("\n10) Closed day yields no slots");
{
  // 2026-09-30 is a Wednesday, closed in the fixture above.
  const r = compute({ businessHours: hours, prepTimeMins: 30, resources, date: "2026-09-30", bookings: [] });
  check("no slots", Object.keys(r.slotAvailability).length === 0);
}

console.log("\n11) Legacy ISO-UTC rows resolve to local wall clock");
{
  // Wide-open day so the grid definitely covers the converted local time.
  const wideHours = Object.fromEntries(
    ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((d) => [
      d,
      { open: "00:00", close: "23:59" },
    ]),
  );

  const utcInstant = new Date(`${DATE}T11:33:00.000Z`);
  const localMins = utcInstant.getHours() * 60 + utcInstant.getMinutes();

  /*
   * The grid steps every 30m from midnight, so the covering slot is the
   * one that starts at or before the booking.
   */
  const coveringSlot = minutesToTime(Math.floor(localMins / 30) * 30);

  const r = compute({
    businessHours: wideHours, prepTimeMins: 30, resources, date: DATE,
    bookings: ["r1", "r2", "r3"].map((id) => ({ scheduledAt: `${DATE}T11:33:00.000Z`, resourceId: id })),
  });

  check(`local conversion is ${minutesToTime(localMins)}`, localMins !== 11 * 60 + 33, minutesToTime(localMins));
  check(`covering slot ${coveringSlot} closed`, r.slotAvailability[coveringSlot]?.available === false, JSON.stringify(r.slotAvailability[coveringSlot]));
  check("naive 11:30 unaffected", r.slotAvailability["11:30"]?.available === true, JSON.stringify(r.slotAvailability["11:30"]));
}

console.log(failures ? `\n${failures} FAILURE(S)` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);