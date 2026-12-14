import { toast } from "sonner";
import { normalizeStayTime, ALL_DAY_OPEN, ALL_DAY_CLOSE, WEEK_DAYS } from "@/lib/business/business-hours";

/* Edits to the business, hours, social links and user. */
export function createBusinessFieldActions({
  normalizedHours,
  t,
  setBusinessField,
  stayTimes,
  setHoursBeforeAllDay,
  hoursBeforeAllDay,
  activeDay,
  setT,
  setUser,
}) {
  /*
   * Patch a single weekday's raw businessHours entry. Days that only exist
   * via the legacy flat seed are written back first so partial edits don't
   * drop their open/close values.
   */
  const updateDayHours = (key, patch) => {
    const normalized = normalizedHours[key] || {};

    const raw = t?.businessHours?.[key];

    const seed =
      raw && typeof raw === "object"
        ? raw
        : normalized.open || normalized.close
          ? { open: normalized.open, close: normalized.close }
          : {};

    setBusinessField("businessHours", {
      ...(t?.businessHours || {}),
      [key]: {
        ...seed,
        ...patch,
      },
    });
  };

  /*
   * Property-wide stay times. Kept at the top level of businessHours so the
   * per-day slot engine continues to read only monday..sunday.
   */
  const updateStayTime = (key, value) => {
    const time = normalizeStayTime(
      value,
      key === "checkIn" ? stayTimes.checkIn : stayTimes.checkOut,
    );

    setBusinessField("businessHours", {
      ...(t?.businessHours || {}),
      [key]: time,
    });
  };

  /*
   * 24 hours is stored in the same shape every other consumer already
   * understands: 00:00-23:59 with no break or second shift. The previous
   * schedule is remembered client-side so the toggle can be undone neatly.
   */
  const setDayAllDay = (key, enabled) => {
    const day = normalizedHours[key] || {};

    if (enabled) {
      setHoursBeforeAllDay((prev) => ({
        ...prev,
        [key]: {
          closed: day.closed,
          open: day.open || "",
          close: day.close || "",
          break: day.break || null,
          shift2: day.shift2 || null,
        },
      }));

      updateDayHours(key, {
        closed: false,
        open: ALL_DAY_OPEN,
        close: ALL_DAY_CLOSE,
        break: null,
        shift2: null,
      });

      return;
    }

    const previous = hoursBeforeAllDay[key];

    updateDayHours(
      key,
      previous
        ? {
            closed: previous.closed,
            open: previous.open,
            close: previous.close,
            break: previous.break,
            shift2: previous.shift2,
          }
        : { open: "09:00", close: "18:00", break: null, shift2: null },
    );
  };

  /*
   * Copy the selected day's schedule (shift, break, extra shift or closed)
   * onto every weekday.
   */
  const applyHoursToAllDays = () => {
    const source = normalizedHours[activeDay];

    if (!source) return;

    const template = source.closed
      ? { closed: true }
      : {
          open: source.open,
          close: source.close,
          ...(source.break?.start && source.break?.end
            ? { break: { start: source.break.start, end: source.break.end } }
            : {}),
          ...(source.shift2?.open && source.shift2?.close
            ? {
                shift2: {
                  open: source.shift2.open,
                  close: source.shift2.close,
                },
              }
            : {}),
        };

    const next = {
      ...(t?.businessHours || {}),
    };

    for (const { key } of WEEK_DAYS) {
      next[key] = { ...template };
    }

    setBusinessField("businessHours", next);

    toast.success(
      `${WEEK_DAYS.find((d) => d.key === activeDay)?.label || "Schedule"} applied to all days`,
    );
  };

  // =========================================================
  // SOCIAL SETTER
  // =========================================================

  const setSocialField = (key, value) => {
    setT((prev) => ({
      ...(prev || {}),
      socialLinks: {
        ...(prev?.socialLinks || {}),
        [key]: value,
      },
    }));
  };

  // =========================================================
  // USER SETTER
  // =========================================================

  const setUserField = (key, value) => {
    setUser((prev) => ({
      ...(prev || {}),
      [key]: value,
    }));
  };

  return {
    updateDayHours,
    updateStayTime,
    setDayAllDay,
    applyHoursToAllDays,
    setSocialField,
    setUserField,
  };
}
