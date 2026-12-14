import { indiaDate } from "@/lib/core/india-time.mjs";
import { PERMISSIONS, OWNER_ONLY_KEYS } from "@/lib/auth/permissions";

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const ATTENDANCE_OPTIONS = [
  {
    value: "present",
    label: "Present",
    cls: "bg-success-surface text-success-foreground",
  },
  {
    value: "absent",
    label: "Absent",
    cls: "bg-danger-surface text-danger-foreground",
  },
  {
    value: "leave",
    label: "Leave",
    cls: "bg-info-surface text-info-foreground",
  },
  {
    value: "half_day",
    label: "Half day",
    cls: "bg-warning-surface text-warning-foreground",
  },
];

export const GRANTABLE = Object.values(PERMISSIONS).filter(
  (p) => !OWNER_ONLY_KEYS.includes(p.key),
);

export const today = () => indiaDate();

export const daysAgo = (n) =>
  indiaDate(new Date(Date.now() - n * 24 * 60 * 60 * 1000));

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
