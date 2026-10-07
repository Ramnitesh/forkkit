"use client";

import Link from "next/link";

import { ShoppingBag, Store } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontAccountButton from "./storefront-account-button";

/**
 * The storefront header, on every breakpoint.
 *
 * The store identity sits on the left; the cart and the profile button sit on
 * the right. The profile button is the single entry point to the menu — there
 * is no separate hamburger — so this file stays the only place the top-right
 * cluster is defined.
 *
 * `/order` and `/services` no longer render a header of their own, so this is
 * the single sticky bar across the whole storefront.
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
    <header className="sticky top-0 z-[100] border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 md:px-6">
        <Link
          href={getTenantUrl(slug, "")}
          className="flex min-w-0 shrink items-center gap-2"
          aria-label={`${name} home`}
        >
          {store?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.logo}
              alt=""
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
              style={{ background: primary, color: getReadableColor(primary) }}
            >
              <Store className="h-4 w-4" />
            </span>
          )}

          <span className="max-w-[8rem] truncate text-sm font-black sm:max-w-[12rem]">
            {name}
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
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

          <StorefrontAccountButton
            primaryColor={primary}
            onPress={onOpenMore}
          />
        </div>
      </div>
    </header>
  );
}
