"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ShoppingBag, Store } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontAccountButton from "./storefront-account-button";
import { getActiveSection, getStorefrontNav } from "./storefront-nav";

/**
 * The desktop storefront header.
 *
 * Desktop only (`md` and up); phones get the fixed avatar + bottom bar from
 * `StorefrontChrome` instead. Holds the store identity on the left, the
 * primary nav links in the middle and the cart + account controls on the
 * right, so the profile is always in the top-right corner as the brand
 * expects.
 *
 * `/order` and `/services` keep their own top bar on phones (back, store name,
 * booking CTA) but collapse it on desktop, where this header is the single
 * source of navigation — one sticky bar instead of two stacked ones.
 */
export default function StorefrontHeader({ slug, store }) {
  const pathname = usePathname();

  const { primary, template } = useTenantTheme();

  const { items } = useCart();

  const section = getActiveSection(pathname, slug);

  const totalItems = items.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  /* Cart is the right-hand control, not a link in the middle. */
  const links = getStorefrontNav(slug, template).filter(
    (item) => item.key !== "cart",
  );

  const name = store?.name || "Store";

  return (
    <header className="sticky top-0 z-[100] hidden border-b border-neutral-200 bg-white/95 backdrop-blur md:block">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-6">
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

          <span className="max-w-[10rem] truncate text-sm font-black">
            {name}
          </span>
        </Link>

        <nav className="flex items-center gap-1">
          {links.map(({ key, label, href }) => {
            const active = section === key;

            return (
              <Link
                key={key}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  active
                    ? ""
                    : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                }`}
                style={
                  active
                    ? { background: primary, color: getReadableColor(primary) }
                    : undefined
                }
              >
                {label}
              </Link>
            );
          })}
        </nav>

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
