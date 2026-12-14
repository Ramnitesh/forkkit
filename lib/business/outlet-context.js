"use client";

import { create } from "zustand";

/**
 * Dashboard outlet context switch.
 *
 * The layout renders an outlet switcher (for multi-outlet tenants).
 * The selection persists per tenant slug in localStorage and is read
 * by every dashboard page to scope its API calls (?outletId=…).
 * "all" means no scoping.
 */
export const useOutletStore = create((set) => ({
  outletId: "all",
  outlets: [],
  setOutletId: (outletId) => set({ outletId }),
  setOutlets: (outlets) => set({ outlets: outlets || [] }),
}));

const storageKey = (slug) => `indocia-outlet-${slug || "default"}`;

export function loadSavedOutletId(slug) {
  if (typeof window === "undefined") return "all";

  try {
    return localStorage.getItem(storageKey(slug)) || "all";
  } catch {
    return "all";
  }
}

export function saveOutletId(slug, outletId) {
  try {
    localStorage.setItem(storageKey(slug), outletId || "all");
  } catch {
    // Ignore storage errors.
  }
}
