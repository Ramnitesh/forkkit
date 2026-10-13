"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * A soft, local wishlist.
 *
 * Deliberately not backed by the API yet: a saved heart is a low-stakes
 * "come back to this" gesture, and letting a shopper collect items before
 * we have a customer session avoids forcing a sign-in just to save one.
 * It stores product *ids* only — the retail template resolves them against
 * the storefront's own product list, so stock and price stay live and a
 * deleted product quietly drops out instead of showing stale data.
 */
export const useWishlist = create(
  persist(
    (set, get) => ({
      ids: [],

      has: (id) => get().ids.includes(id),

      toggle: (id) =>
        set((state) => ({
          ids: state.ids.includes(id)
            ? state.ids.filter((value) => value !== id)
            : [...state.ids, id],
        })),

      remove: (id) =>
        set((state) => ({
          ids: state.ids.filter((value) => value !== id),
        })),

      clear: () => set({ ids: [] }),
    }),
    { name: "indocia-wishlist" },
  ),
);
