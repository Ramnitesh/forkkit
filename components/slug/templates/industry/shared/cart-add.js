"use client";

import { useCallback, useEffect } from "react";

import { useCart } from "@/lib/storefront/cart-store";

/**
 * The one place the retail pages put a product in the cart.
 *
 * The storefront home owns its `quickAdd` (it is passed down from
 * `app/t/[slug]/page.js`), but the standalone shop, product and wishlist
 * pages are their own routes and add directly. They share this so a cart line
 * always has the same shape - and always gets the right tenant, since the cart
 * store is keyed by slug and a product page can be the first thing a visitor
 * opens.
 */
export function useStorefrontCart(slug) {
  const addItem = useCart((state) => state.addItem);
  const setTenant = useCart((state) => state.setTenant);

  useEffect(() => {
    if (slug) setTenant(slug);
  }, [slug, setTenant]);

  const add = useCallback(
    (product, options = {}) => {
      if (!product?.id) return;

      const {
        catIcon = "🛍️",
        qty = 1,
        variantLabel = null,
        variantKey = null,
        variantOptionIds = {},
        addonIds = [],
        addons = [],
        cakeMessage = null,
        unitPrice,
      } = options;

      addItem({
        productId: product.id,
        name: product.name,
        image: product.images?.[0] || null,
        qty,
        unitPrice:
          unitPrice ?? Number(product.discountPrice ?? product.price ?? 0),
        variantLabel,
        variantKey,
        variantOptionIds,
        addonIds,
        addons,
        cakeMessage,
        diet: product.diet || "veg",
        catIcon,
      });
    },
    [addItem],
  );

  return { add };
}
