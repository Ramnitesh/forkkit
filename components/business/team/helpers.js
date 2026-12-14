import { PERMISSION_ACTIONS } from "@/lib/auth/permissions";

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

export function hasGrant(perms, key, action) {
  const list = Array.isArray(perms) ? perms : [];
  return list.includes(`${key}:${action}`) || list.includes(key);
}

export function grantedModuleCount(perms) {
  const list = Array.isArray(perms) ? perms : [];
  return new Set(list.map((g) => String(g).split(":")[0])).size;
}

export function toggleGrant(perms, key, action) {
  const cur = new Set(Array.isArray(perms) ? perms : []);

  if (cur.has(key)) {
    cur.delete(key);
    PERMISSION_ACTIONS.forEach((a) => {
      cur.add(`${key}:${a}`);
    });
  }

  const permission = `${key}:${action}`;

  if (cur.has(permission)) {
    cur.delete(permission);
  } else {
    cur.add(permission);
  }

  const moduleGrants = [...cur].filter((grant) => grant.startsWith(`${key}:`));

  const hasAnyGrant = moduleGrants.length > 0;
  const hasNonReadGrant = moduleGrants.some((grant) => grant !== `${key}:read`);

  if (hasAnyGrant && !cur.has(`${key}:read`)) {
    cur.add(`${key}:read`);
  }

  if (!hasNonReadGrant && action !== "read") {
    cur.add(`${key}:read`);
  }

  return [...cur];
}

export function hoursBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return null;

  const [hi, mi] = String(checkIn).split(":").map(Number);
  const [ho, mo] = String(checkOut).split(":").map(Number);

  if ([hi, mi, ho, mo].some((n) => Number.isNaN(n))) return null;

  let mins = ho * 60 + mo - (hi * 60 + mi);

  if (mins < 0) mins += 24 * 60;

  const h = Math.floor(mins / 60);
  const m = mins % 60;

  if (m) return `${h}h ${m}m`;
  return `${h}h`;
}

export const STATUS_CHIP = {
  present: "bg-success-surface text-success-foreground",
  absent: "bg-danger-surface text-danger-foreground",
  leave: "bg-info-surface text-info-foreground",
  half_day: "bg-warning-surface text-warning-foreground",
};

export function statusChip(status) {
  return STATUS_CHIP[status] || "bg-muted text-muted-foreground";
}

export const token = () => localStorage.getItem("indocia-token");
