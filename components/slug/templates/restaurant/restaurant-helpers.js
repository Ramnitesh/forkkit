"use client";

import { useEffect, useState } from "react";
import { getTenantUrl } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/* =========================================================
   HELPERS
========================================================= */
export const getDiscountPercent = (product) => {
  if (!product.discountPrice || !product.price) {
    return null;
  }

  return Math.round(100 - (product.discountPrice / product.price) * 100);
};

/*
 * Returns a builder for product page links. A store subdomain has to link to
 * `/product/…`, because middleware adds the `/t/<slug>` part itself. The server
 * cannot see which host the page is on, and hydration leaves a mismatched
 * `href` in place, so the host-aware link is applied after mount.
 */
export function useProductUrl(slug) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (product, icon) => {
    const query = icon ? `?cat=${encodeURIComponent(icon)}` : "";
    const path = `/product/${productRef(product)}${query}`;

    return mounted ? getTenantUrl(slug, path) : `/t/${slug}${path}`;
  };
}
