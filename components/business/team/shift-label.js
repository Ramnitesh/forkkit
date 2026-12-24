import { formatTimeShort, getDayHours } from "@/lib/business/business-hours";

/*
 * What a day's working hours read as. A member with no shift of their own is working the
 * store's opening hours, so it says that instead of "No shift today".
 */
export function shiftLabel(shifts, businessHours, day) {
  if (shifts?.length) return shifts.map((s) => `${s.startTime}–${s.endTime}`).join(", ");

  const hours = getDayHours(businessHours, day);

  if (!hours) return businessHours ? "Store closed" : "No shift set";

  return `Store hours ${formatTimeShort(hours.open)}–${formatTimeShort(hours.close)}`;
}
