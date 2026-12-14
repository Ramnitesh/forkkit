"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import {
  getStoredCustomer,
  customerAuthHeaders,
} from "../auth/customer-session";

/**
 * The storefront wishlist.
 *
 * It used to be a `zustand` store persisted under one global key, which meant a
 * heart saved at one store showed up at every other store the browser had ever
 * visited - the two tenants shared a single list of product ids. It also had no
 * memory beyond the browser: clearing storage, or moving to another device,
 * lost everything, and signing in did nothing to reunite a shopper with the
 * items they had saved as a guest.
 *
 * This module fixes all three:
 *
 *   - ids are kept under a per-tenant key (`indocia-wishlist-<slug>`),
 *   - a signed-in customer's list is mirrored to the server
 *     (`GET/PATCH /api/customer/wishlist`), and
 *   - a guest list is merged into the account the first time that customer
 *     signs in, so nothing is dropped at the door.
 *
 * State is shared across every component on the page through a tiny
 * `useSyncExternalStore` store rather than React context, because the header
 * badge, a product card and the wishlist page all live in different subtrees
 * and a heart has to light up in all of them at once.
 */

const EMPTY = [];

/* slug -> string[] (the live, in-memory copy). */
const memory = new Map();

/* Components subscribed to any change. */
const listeners = new Set();

/* Slugs whose local+server state has already been reconciled this session. */
const hydrated = new Set();

/* Slugs with an in-flight merge, so several mounted components share one GET. */
const syncing = new Set();

/* Pending debounced server writes, keyed by slug. */
const pushTimers = new Map();

const ackKey = (slug) => `indocia-wishlist-${slug || "global"}`;

const emit = () => {
  listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
  listeners.add(listener);

  return () => listeners.delete(listener);
};

const getIds = (slug) => memory.get(slug) || EMPTY;

/* =========================================================
   LOCAL STORAGE
   ========================================================= */

export function readLocalWishlist(slug) {
  if (typeof window === "undefined" || !slug) return EMPTY;

  try {
    const raw = window.localStorage.getItem(ackKey(slug));

    if (!raw) return EMPTY;

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) return EMPTY;

    return parsed.filter((value) => typeof value === "string" && value);
  } catch {
    return EMPTY;
  }
}

function writeLocalWishlist(slug, ids) {
  if (typeof window === "undefined" || !slug) return;

  try {
    window.localStorage.setItem(ackKey(slug), JSON.stringify(ids));
  } catch {
    /* storage disabled - the in-memory copy still drives this session */
  }
}

const dedupe = (ids) => {
  const seen = new Set();

  const out = [];

  for (const id of ids) {
    if (typeof id !== "string" || !id || seen.has(id)) continue;

    seen.add(id);

    out.push(id);
  }

  return out;
};

/* =========================================================
   SERVER SYNC
   ========================================================= */

async function pushWishlist(slug, ids) {
  const stored = getStoredCustomer(slug);

  if (!stored?.token) return;

  try {
    await fetch("/api/customer/wishlist", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...customerAuthHeaders(slug, stored.token),
      },
      body: JSON.stringify({ ids }),
    });
  } catch {
    /* Offline. The local copy is the source of truth and the next change -
       or the next sign-in merge - writes it again. */
  }
}

function schedulePush(slug, ids) {
  if (typeof window === "undefined") return;

  const stored = getStoredCustomer(slug);

  if (!stored?.token) return;

  clearTimeout(pushTimers.get(slug));

  pushTimers.set(
    slug,
    setTimeout(() => {
      pushTimers.delete(slug);

      pushWishlist(slug, getIds(slug));
    }, 600),
  );
}

/*
 * Reconcile the guest list with the account's server list. Exported so a login
 * path can force the merge at the moment a session is adopted - that is the
 * only moment the account's list becomes knowable, and waiting for the next
 * mount would leave the just-signed-in shopper looking at an empty heart.
 */
export async function mergeWishlistOnLogin(slug) {
  if (typeof window === "undefined" || !slug) return;

  const stored = getStoredCustomer(slug);

  if (!stored?.token) return;

  if (syncing.has(slug)) return;

  syncing.add(slug);

  const local = readLocalWishlist(slug);

  try {
    const res = await fetch("/api/customer/wishlist", {
      headers: customerAuthHeaders(slug, stored.token),
      cache: "no-store",
    });

    if (!res.ok) return;

    const data = await res.json().catch(() => ({}));

    const server = Array.isArray(data?.ids) ? data.ids : [];

    const merged = dedupe([...server, ...local]);

    memory.set(slug, merged);

    writeLocalWishlist(slug, merged);

    emit();

    /*
     * Only write back when the merge actually added something. A straight
     * sign-in with an empty guest list and an unchanged server list is not a
     * reason to touch the row.
     */
    const changed =
      merged.length !== server.length ||
      merged.some((id, index) => id !== server[index]);

    if (changed) await pushWishlist(slug, merged);
  } catch {
    /* Offline: keep whatever the guest already had. */
  }
}

/* =========================================================
   WRITES
   ========================================================= */

function setIds(slug, ids) {
  const next = dedupe(ids);

  memory.set(slug, next);

  writeLocalWishlist(slug, next);

  emit();
}

export function toggleWishlist(slug, id) {
  if (!slug || !id) return;

  const current = getIds(slug);

  const next = current.includes(id)
    ? current.filter((value) => value !== id)
    : [...current, id];

  setIds(slug, next);

  schedulePush(slug, next);
}

export function removeWishlist(slug, id) {
  if (!slug || !id) return;

  const next = getIds(slug).filter((value) => value !== id);

  setIds(slug, next);

  schedulePush(slug, next);
}

export function clearWishlist(slug) {
  if (!slug) return;

  setIds(slug, EMPTY);

  schedulePush(slug, EMPTY);
}

/* =========================================================
   HOOK
   ========================================================= */

/**
 * Read and change the wishlist for one tenant.
 *
 * Returns the live id list plus `has`/`toggle`/`remove`/`clear`. Mounting in
 * several components at once is fine - the underlying store is shared, and the
 * first-time hydration/merge runs once per slug.
 */
export function useWishlistStore(slug) {
  const ids = useSyncExternalStore(
    subscribe,
    () => getIds(slug),
    () => EMPTY,
  );

  useEffect(() => {
    if (!slug) return;

    if (!hydrated.has(slug)) {
      hydrated.add(slug);

      memory.set(slug, readLocalWishlist(slug));

      emit();
    }

    /*
     * A signed-in customer's list is authoritative-ish: merge it in even on a
     * later mount, so a change made in another tab/device shows up here without
     * a full reload.
     */
    mergeWishlistOnLogin(slug)
      .catch(() => {})
      .finally(() => syncing.delete(slug));
  }, [slug]);

  const has = useCallback((id) => ids.includes(id), [ids]);

  const toggle = useCallback((id) => toggleWishlist(slug, id), [slug]);

  const remove = useCallback((id) => removeWishlist(slug, id), [slug]);

  const clear = useCallback(() => clearWishlist(slug), [slug]);

  return useMemo(
    () => ({ ids, has, toggle, remove, clear, count: ids.length }),
    [ids, has, toggle, remove, clear],
  );
}
