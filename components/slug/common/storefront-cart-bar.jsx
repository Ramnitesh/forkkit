"use client";

import Link from "next/link";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, ShoppingBag } from "lucide-react";

import { useCart } from "@/lib/storefront/cart-store";
import { getTenantUrl } from "@/lib/business/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * The storefront's global "View cart" bar.
 *
 * Mounted once by the chrome, so every page and every template gets the same
 * affordance: the moment the cart holds an item, a bar rises from the bottom
 * with the line count, the running total and a link into the cart. It replaces
 * the per-page bars that used to carry this (the home page's desktop-only pill
 * and the order page's own bar), which were missing on phones and on the
 * standalone shop, product and wishlist pages entirely - the pages a shopper
 * actually adds from.
 *
 * The chrome hides it on the cart page itself (the bar would point at the page
 * you are already on) and on the booking flow, whose own bottom action owns
 * that space.
 */
export default function StorefrontCartBar({ slug, hidden = false }) {
  const { items } = useCart();

  const { primary } = useTenantTheme();

  const count = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);

  const total = items.reduce(
    (sum, item) => sum + Number(item.qty || 0) * Number(item.unitPrice || 0),
    0,
  );

  const visible = !hidden && count > 0;

  const foreground = getReadableColor(primary);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: "tween", duration: 0.2 }}
          /*
           * pointer-events-none on the full-width wrapper so the transparent
           * margins beside the pill never swallow a tap on the page below;
           * the pill itself re-enables them.
           */
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[45] px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-2 md:px-6"
        >
          <Link
            href={getTenantUrl(slug, "/cart")}
            aria-label={`View cart, ${count} ${count === 1 ? "item" : "items"}`}
            className="pointer-events-auto mx-auto flex max-w-6xl items-center md:ml-auto md:mr-0 md:max-w-sm justify-between gap-3 rounded-2xl px-5 py-3 shadow-2xl transition active:scale-[0.99]"
            style={{ background: primary, color: foreground }}
          >
            <span className="flex items-center gap-2.5">
              <ShoppingBag className="h-5 w-5 shrink-0" />

              <span className="flex flex-col leading-tight">
                <span className="text-sm font-bold">
                  {count} {count === 1 ? "item" : "items"}
                </span>

                <span className="text-xs opacity-80">{inr(total)}</span>
              </span>
            </span>

            <span className="flex items-center gap-0.5 text-sm font-black">
              View Cart
              <ChevronRight className="h-5 w-5" />
            </span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
