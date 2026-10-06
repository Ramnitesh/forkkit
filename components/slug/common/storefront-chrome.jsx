"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ShoppingBag } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontAccountButton from "./storefront-account-button";

/*
 * Routes that must not carry the floating controls.
 *
 * `/account` has its own sticky header with the same avatar and name — a
 * second one would sit on top of it — and `/invoice/[id]` is meant to be
 * printed, where a fixed overlay would appear on every page of the output.
 *
 * Matched on the tail rather than the whole pathname so a store reached on a
 * tenant subdomain (`/cart`, not `/t/<slug>/cart`) is recognised the same way.
 */
const BARE_ROUTES = ["/account", "/invoice"];

function isBareRoute(pathname, slug) {
  if (!pathname) return false;

  const escaped = String(slug || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const path = pathname
    .replace(new RegExp(`^/t/${escaped}`), "")
    .replace(/\/$/, "");

  return BARE_ROUTES.some(
    (route) => path === route || path.startsWith(`${route}/`),
  );
}

/**
 * The floating cart and account controls, for every tenant page.
 *
 * These used to live in `app/t/[slug]/page.js`, which meant a customer who
 * followed a link to the cart, the booking form or the order list had no way
 * back to their account except the browser's back button — the one thing they
 * would not think to reach for on a phone. Rendered from the tenant layout
 * instead, so it is part of the store rather than of one page of it.
 *
 * The slug arrives as a prop because it is the only thing the layout knows that
 * this component cannot: on a tenant subdomain the host names the store and
 * the path does not, so parsing it out of the URL here would find nothing.
 */
export default function StorefrontChrome({ slug }) {
  const pathname = usePathname();

  const { primary } = useTenantTheme();

  const { items } = useCart();

  if (!slug || isBareRoute(pathname, slug)) return null;

  const totalItems = items.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  return (
    <div className="fixed right-4 top-4 z-[100] flex items-center gap-2">
      <Link href={getTenantUrl(slug, "/cart")} aria-label="Your cart">
        <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg">
          <ShoppingBag className="h-5 w-5" style={{ color: primary }} />

          {totalItems > 0 && (
            <span
              className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold"
              style={{
                background: primary,
                color: getReadableColor(primary),
              }}
            >
              {totalItems}
            </span>
          )}
        </div>
      </Link>

      <StorefrontAccountButton slug={slug} primaryColor={primary} />
    </div>
  );
}
