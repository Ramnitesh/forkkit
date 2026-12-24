import { getDayHours } from "@/lib/business/business-hours";

const toMins = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ""));

  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const toTime = (mins) => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;

  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/*
 * Check in / out a member is marked with. Their own shift for the day wins; otherwise the
 * store's opening hours. Half day is the first half of that span. Absent and leave have none.
 */
export function defaultTimes(status, shifts, businessHours, day) {
  if (status !== "present" && status !== "half_day") return {};

  let start;
  let end;

  if (shifts?.length) {
    start = shifts[0].startTime;
    end = shifts[shifts.length - 1].endTime;
  } else {
    const hours = getDayHours(businessHours, day);

    start = hours?.open;
    end = hours?.close;
  }

  const s = toMins(start);
  let e = toMins(end);

  if (s === null || e === null) return {};
  if (e <= s) e += 1440;

  return {
    checkIn: toTime(s),
    checkOut: toTime(status === "half_day" ? s + (e - s) / 2 : e),
  };
}
