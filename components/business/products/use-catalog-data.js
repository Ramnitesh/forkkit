"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useOutletStore } from "@/lib/business/outlet-context";

/* Loads the business profile and the catalog. */
export function useCatalogData({ setT, setLoading, setItems, setCats, labels }) {
  /* =========================================================
     LOAD BUSINESS PROFILE + ENTITLEMENTS
  ========================================================= */

  useEffect(() => {
    const loadBusinessSubscription = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        if (!token) {
          toast.error("Authentication required");
          return;
        }

        const headers = {
          Authorization: `Bearer ${token}`,
        };

        const meRes = await fetch("/api/business/me", {
          headers,
        });

        const meData = await meRes.json();

        const tenant = meData.tenant || meData.business || {};

        /*
         * /business/me already carries the server-derived catalog
         * entitlement and enabled modules. The plan/subscription overview
         * endpoint was removed in the feature-entitlements migration, so
         * there is nothing else to merge here.
         */
        const normalizedTenant = {
          ...tenant,
        };

        setT(normalizedTenant);

        /*
         * Keep localStorage tenant synchronized.
         *
         * This is important because the salon mode
         * uses indocia-tenant as the immediate fallback.
         */
        try {
          localStorage.setItem(
            "indocia-tenant",
            JSON.stringify(normalizedTenant),
          );
        } catch (error) {
          console.error("Failed to update stored tenant:", error);
        }
      } catch (error) {
        console.error("Business subscription load error:", error);

        toast.error(
          error?.message || "Failed to load subscription information.",
        );
      }
    };

    loadBusinessSubscription();
  }, []);

  /* =========================================================
     LOAD PRODUCTS
  ========================================================= */

  const outletId = useOutletStore((s) => s.outletId);

  const load = async () => {
    setLoading(true);

    try {
      const token = localStorage.getItem("indocia-token");

      /*
       * Outlet context switch: scope the catalog to the selected
       * branch (shared rows with no outlet are always included).
       */
      const d = await fetch(
        `/api/business/products${outletId && outletId !== "all" ? `?outletId=${encodeURIComponent(outletId)}` : ""}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      ).then((r) => r.json());

      setItems(d.products || []);

      setCats(d.categories || []);

      return d.categories || [];
    } catch (error) {
      console.error("Products load error:", error);

      toast.error(`Failed to load ${labels.items.toLowerCase()}`);

      return [];
    } finally {
      setLoading(false);
    }
  };

  return { outletId, load };
}
