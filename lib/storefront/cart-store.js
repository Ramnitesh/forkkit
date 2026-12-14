"use client";
import { create } from "zustand";
import { createId } from "@/lib/core/id";

function sameCartSelection(left, right) {
  return (
    left.productId &&
    left.productId === right.productId &&
    (left.variantKey || left.variantLabel || null) ===
      (right.variantKey || right.variantLabel || null) &&
    (left.cakeMessage || null) === (right.cakeMessage || null) &&
    Number(left.unitPrice) === Number(right.unitPrice) &&
    JSON.stringify(left.addons || []) === JSON.stringify(right.addons || [])
  );
}

function mergeCartItems(items) {
  return items.reduce((merged, item) => {
    const index = merged.findIndex((existing) =>
      sameCartSelection(existing, item),
    );

    if (index === -1) {
      merged.push(item);
      return merged;
    }

    merged[index] = {
      ...merged[index],
      qty: Number(merged[index].qty || 0) + Number(item.qty || 0),
    };

    return merged;
  }, []);
}

/*
 * One storage slot per storefront.
 *
 * localStorage is shared by every tab of the browser, and customers routinely
 * keep two stores open side by side. A single `indocia-cart` key made those
 * tabs write over each other: opening store B cleared or replaced store A's
 * cart. Scoping the key by slug keeps each store's cart independent while the
 * tab still shares it with other tabs on the same store.
 */
const STORAGE_PREFIX = "indocia-cart:";
const LEGACY_KEY = "indocia-cart";

function cartKey(slug) {
  return `${STORAGE_PREFIX}${slug}`;
}

function hasStoredCart(slug) {
  if (typeof window === "undefined" || !slug) return false;

  try {
    return window.localStorage.getItem(cartKey(slug)) !== null;
  } catch {
    return false;
  }
}

function parseItems(raw) {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed) ? parsed : parsed?.items;

    return Array.isArray(items) ? mergeCartItems(items) : null;
  } catch {
    return null;
  }
}

function readStoredItems(slug) {
  if (typeof window === "undefined" || !slug) return [];

  try {
    return parseItems(window.localStorage.getItem(cartKey(slug))) || [];
  } catch {
    return [];
  }
}

/*
 * Carts written before the per-slug keys existed live under `indocia-cart`
 * as `{ state: { tenantSlug, items }, version }` (zustand's persist shape).
 * The first tab that opens a store claims that cart for its matching slug so
 * an upgrade does not silently empty the customer's bag.
 */
function readLegacyItems(slug) {
  if (typeof window === "undefined" || !slug) return null;

  try {
    const raw = window.localStorage.getItem(LEGACY_KEY);

    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const state = parsed?.state ?? parsed;

    if (!state || typeof state !== "object") return null;
    if (state.tenantSlug && state.tenantSlug !== slug) return null;

    return Array.isArray(state.items) ? mergeCartItems(state.items) : null;
  } catch {
    return null;
  }
}

function writeStoredItems(slug, items) {
  if (typeof window === "undefined" || !slug) return;

  try {
    window.localStorage.setItem(cartKey(slug), JSON.stringify({ items }));
  } catch {
    /* Private mode / quota: the cart still works for this tab. */
  }
}

function persistCurrent(get) {
  const { tenantSlug, items } = get();

  writeStoredItems(tenantSlug, items);
}

export const useCart = create((set, get) => ({
  tenantSlug: null,
  items: [],
  setTenant: (slug) => {
    if (!slug) return;

    const state = get();

    if (state.tenantSlug === slug) return;

    /*
     * First bind on this page load. An in-memory line can exist when a
     * component adds before the chrome has bound the slug; adopt it rather
     * than trading it for the (empty) stored cart.
     */
    if (!state.tenantSlug) {
      if (state.items.length) {
        set({ tenantSlug: slug });
        writeStoredItems(slug, state.items);

        return;
      }

      if (!hasStoredCart(slug)) {
        const legacy = readLegacyItems(slug);

        if (legacy) writeStoredItems(slug, legacy);
      }

      set({ tenantSlug: slug, items: readStoredItems(slug) });

      return;
    }

    /* Bind a different store without dropping the outgoing cart. */
    writeStoredItems(state.tenantSlug, state.items);
    set({ tenantSlug: slug, items: readStoredItems(slug) });
  },
  addItem: (item) => {
    set((state) => {
      const matchingItem = state.items.find((existing) =>
        sameCartSelection(existing, item),
      );

      if (matchingItem) {
        return {
          items: state.items.map((existing) =>
            existing.lineId === matchingItem.lineId
              ? {
                  ...existing,
                  qty: Number(existing.qty || 0) + Number(item.qty || 1),
                }
              : existing,
          ),
        };
      }

      return {
        items: [...state.items, { ...item, lineId: createId() }],
      };
    });

    persistCurrent(get);
  },
  updateQty: (lineId, qty) => {
    set({
      items: get().items.map((i) =>
        i.lineId === lineId ? { ...i, qty: Math.max(1, qty) } : i,
      ),
    });

    persistCurrent(get);
  },
  removeItem: (lineId) => {
    set({ items: get().items.filter((i) => i.lineId !== lineId) });

    persistCurrent(get);
  },
  clear: () => {
    set({ items: [] });

    persistCurrent(get);
  },
}));

/*
 * Keep tabs that are on the *same* store in step. A write from another tab
 * fires `storage` here; we only accept the key for the store this tab has
 * bound, so a second store's tab can never leak into this one.
 */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    const slug = useCart.getState().tenantSlug;

    if (!slug || event.key !== cartKey(slug)) return;

    useCart.setState({
      items: parseItems(event.newValue) || [],
    });
  });
}
