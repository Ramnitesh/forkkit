"use client";

import { usePathname } from "next/navigation";

import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontAccountButton from "./storefront-account-button";
import StorefrontBottomNav from "./storefront-bottom-nav";
import StorefrontHeader from "./storefront-header";
import { getStorefrontPath } from "./storefront-nav";

/*
 * Routes that must not carry storefront navigation.
 *
 * `/invoice/[id]` is meant to be printed, where a fixed top-right badge and a
 * bottom bar would appear on every page of the output. Matched on the path
 * after the `/t/<slug>` prefix so a store on a tenant subdomain (`/invoice`)
 * is treated the same as one reached at `/t/<slug>/invoice`.
 */
const BARE_ROUTES = ["/invoice"];

function isBareRoute(pathname, slug) {
  const path = getStorefrontPath(pathname, slug);

  return BARE_ROUTES.some(
    (route) => path === route || path.startsWith(`${route}/`),
  );
}

/**
 * The storefront shell: desktop header, mobile top-right profile and the
 * mobile bottom navigation, for every tenant page.
 *
 * Desktop gets the full header (brand, nav links, cart and profile). Phones
 * get a fixed profile badge in the top-right corner plus the bottom bar, so
 * the profile is always reachable and the primary destinations are always a
 * thumb away. The desktop header on `/order` and `/services` is suppressed
 * because those two pages render their own sticky top bar.
 */
export default function StorefrontChrome({ slug, store }) {
  const pathname = usePathname();

  const { primary } = useTenantTheme();

  if (!slug || isBareRoute(pathname, slug)) return null;

  return (
    <>
      <StorefrontHeader slug={slug} store={store} />

      {/* Mobile profile, always in the top-right corner. */}
      <div className="fixed right-4 top-4 z-[100] md:hidden">
        <StorefrontAccountButton slug={slug} primaryColor={primary} />
      </div>

      <StorefrontBottomNav slug={slug} store={store} />
    </>
  );
}
