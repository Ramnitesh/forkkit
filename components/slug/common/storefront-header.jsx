"use client";

import Link from "next/link";

import { Menu, ShoppingBag, Store } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontAccountButton from "./storefront-account-button";

/**
 * The desktop storefront header.
 *
 * Desktop only (`md` and up); phones get the fixed avatar + bottom bar from
 * `StorefrontChrome` instead.
 *
 * The header is deliberately minimal: the store identity and a menu button on
 * the left, and the cart + profile on the right. The primary destinations and
 * the account sections all live in the one right-hand menu sheet, opened from
 * the menu button — the same sheet the mobile bottom bar opens — so the two
 * breakpoints can never disagree about what the menu contains.
 *
 * `/order` and `/services` keep their own top bar on phones (back, store name,
 * booking CTA) but collapse it on desktop, where this header is the single
 * sticky bar.
 */
export default function StorefrontHeader({ slug, store, onOpenMore }) {
  const { primary } = useTenantTheme();

  const { items } = useCart();

  const totalItems = items.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  const name = store?.name || "Store";

  return (
    <header className="sticky top-0 z-[100] hidden border-b border-neutral-200 bg-white/95 backdrop-blur md:block">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-6">
        <Link
          href={getTenantUrl(slug, "")}
          className="flex shrink-0 items-center gap-2"
          aria-label={`${name} home`}
        >
          {store?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.logo}
              alt=""
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            <span
              className="grid h-8 w-8 place-items-center rounded-full"
              style={{ background: primary, color: getReadableColor(primary) }}
            >
              <Store className="h-4 w-4" />
            </span>
          )}

          <span className="max-w-[12rem] truncate text-sm font-black">
            {name}
          </span>
        </Link>

        <button
          type="button"
          onClick={onOpenMore}
          className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
        >
          <Menu className="h-4 w-4" />
          Menu
        </button>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href={getTenantUrl(slug, "/cart")}
            aria-label="Your cart"
            className="relative grid h-10 w-10 place-items-center rounded-full transition hover:bg-neutral-100"
          >
            <ShoppingBag className="h-5 w-5" />

            {totalItems > 0 && (
              <span
                className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold"
                style={{
                  background: primary,
                  color: getReadableColor(primary),
                }}
              >
                {totalItems}
              </span>
            )}
          </Link>

          <StorefrontAccountButton slug={slug} primaryColor={primary} />
        </div>
      </div>
    </header>
  );
}
