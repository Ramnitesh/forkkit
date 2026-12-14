"use client";

import { create } from "zustand";
import { SERVICE_TEMPLATES } from "@/lib/catalog/product-types";

/**
 * Central tenant store for the business dashboard area.
 *
 * The business layout and the dashboard both dispatch the fetched tenant
 * here once, and every other business page (settings, orders, categories,
 * products, ...) reads `isSalon` / `businessType` from this single source
 * instead of re-computing it locally.
 */
export const useTenantStore = create((set) => ({
  tenant: null,
  isSalon: false,
  setTenant: (tenant) =>
    set({
      tenant: tenant || null,
      isSalon: SERVICE_TEMPLATES.includes(
        String(tenant?.template || "").toLowerCase(),
      ),
    }),
  clearTenant: () => set({ tenant: null, isSalon: false }),
}));