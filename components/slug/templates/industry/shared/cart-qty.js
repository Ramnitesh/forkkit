"use client";

import { useCallback, useMemo } from "react";

import { useCart } from "@/lib/storefront/cart-store";

/**
 * Per-product cart quantity, for the storefront's add → stepper controls.
 *
 * The cart stores one line per *add* (so a product configured with variants
 * can have several lines). The UI only cares how many of a product are in
 * the cart, so this collapses those lines to a single count and offers one
 * `decrement` that walks the lines back down the same way they were built:
 * reduce the most recent line, and remove it when it hits zero.
 */
export function useCartQty() {
  const items = useCart((state) => state.items);
  const updateQty = useCart((state) => state.updateQty);
  const removeItem = useCart((state) => state.removeItem);

  const counts = useMemo(() => {
    const map = {};

    for (const item of items) {
      if (!item.productId) continue;

      map[item.productId] =
        (map[item.productId] || 0) + Number(item.qty || 0);
    }

    return map;
  }, [items]);

  const decrement = useCallback(
    (productId) => {
      const line = [...items]
        .reverse()
        .find((item) => item.productId === productId);

      if (!line) return;

      const qty = Number(line.qty || 0);

      if (qty > 1) updateQty(line.lineId, qty - 1);
      else removeItem(line.lineId);
    },
    [items, updateQty, removeItem],
  );

  /*
   * Top up the plain line for a product if there is one, instead of
   * pushing a second line for the same thing. Returns false when there
   * is nothing to merge into (no line, or the line carries a variant /
   * addons), so the caller can fall back to its own add flow.
   */
  const increment = useCallback(
    (product) => {
      const line = [...items]
        .reverse()
        .find(
          (item) =>
            item.productId === product.id &&
            !item.variantLabel &&
            (!item.addons || item.addons.length === 0),
        );

      if (!line) return false;

      updateQty(line.lineId, Number(line.qty || 0) + 1);

      return true;
    },
    [items, updateQty],
  );

  return { counts, decrement, increment };
}
