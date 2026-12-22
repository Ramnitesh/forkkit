"use client";

import { useTenantStore } from "@/lib/business/tenant-store";

/* Whether the business has the customer wallet feature on. Unknown (tenant not loaded yet) counts as on. */
export function useWalletEnabled() {
  return useTenantStore((state) =>
    Array.isArray(state.tenant?.enabledModules) ? state.tenant.enabledModules.includes("customerWallet") : true,
  );
}
