"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function useCategoryData({ router, labels }) {
  const [cats, setCats] = useState([]);
  const [products, setProducts] = useState([]);

  const [subscription, setSubscription] = useState(null);
  const [tenant, setTenant] = useState(null);

  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        router.push("/business/login");
        return;
      }

      const [categoryResponse, productResponse, meResponse] = await Promise.all(
        [
          fetch("/api/business/categories", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),

          fetch("/api/business/products", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),

          fetch("/api/business/me", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        ],
      );

      const categoryData = await categoryResponse.json();

      const productData = await productResponse.json();

      let meData = {};

      try {
        meData = await meResponse.json();
      } catch {
        meData = {};
      }

      if (!categoryResponse.ok) {
        throw new Error(categoryData?.error || "Failed to load categories");
      }

      if (!productResponse.ok) {
        throw new Error(productData?.error || labels.productLoadError);
      }

      setCats(categoryData.categories || []);

      setProducts(productData.products || []);

      /*
       * The catalog entitlement (free vs catalog250/unlimited) is resolved
       * server-side from active features and delivered by /business/me. The
       * plan/subscription layer that used to answer this was removed in the
       * feature-entitlements migration.
       */
      const meTenant = meData?.tenant || meData?.business || null;

      const entitlement = meTenant?.catalogEntitlement || null;

      const detectedTenant =
        categoryData?.tenant || productData?.tenant || meTenant || null;

      setTenant(
        detectedTenant && entitlement && !detectedTenant.catalogEntitlement
          ? { ...detectedTenant, catalogEntitlement: entitlement }
          : detectedTenant,
      );

      setSubscription({
        catalogEntitlement: entitlement,
        storefrontPro: entitlement ? entitlement.tier !== "free" : undefined,
      });
    } catch (error) {
      console.error("Failed to load categories:", error);

      toast.error(error?.message || "Failed to load categories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return {
    cats,
    setCats,
    products,
    subscription,
    tenant,
    loading,
    load,
  };
}
