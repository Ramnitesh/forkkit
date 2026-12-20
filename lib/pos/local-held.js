/*
 * Bills that were still being rung up (never saved to the server) and were set aside - when another
 * held item was recalled over them, or saving a hold failed. They are kept in this browser's local
 * storage, per business, so the Held items list can offer them back.
 */
const MAX_ENTRIES = 20;
export const HELD_CHANGED_EVENT = "forkkit:held-changed";
/* Deferred: it can be called while React is rendering (from a state updater), and listeners set state of other components. */
const announce = () => queueMicrotask(() => window.dispatchEvent(new Event(HELD_CHANGED_EVENT)));
const keyFor = (tenantId) => `indocia-pos-held:${tenantId || "default"}`;

export function readLocalHeld(tenantId) {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(keyFor(tenantId)) || "[]");
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && entry.id && Array.isArray(entry.items)) : [];
  } catch {
    return [];
  }
}

export function writeLocalHeld(tenantId, entries) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyFor(tenantId), JSON.stringify(entries.slice(0, MAX_ENTRIES)));
    announce();
  } catch {
    /* Storage full or blocked: the bill just cannot be kept. */
  }
}

export const newLocalId = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/* The ids of server records the operator put on hold: only these are listed in Held items. */
const idsKey = (tenantId) => `indocia-pos-held-ids:${tenantId || "default"}`;

export function readHeldIds(tenantId) {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(idsKey(tenantId)) || "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function writeHeldIds(tenantId, ids) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(idsKey(tenantId), JSON.stringify(ids.slice(0, 200)));
    announce();
  } catch {
    /* Storage full or blocked. */
  }
}

/* How many items Held items would list from this device: drafts plus records put on hold. */
export const readHeldCount = (tenantId) => readLocalHeld(tenantId).length + readHeldIds(tenantId).length;
