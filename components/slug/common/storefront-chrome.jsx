"use client";

import { useState } from "react";

import { usePathname } from "next/navigation";

import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontAccountButton from "./storefront-account-button";
import StorefrontBottomNav from "./storefront-bottom-nav";
import StorefrontHeader from "./storefront-header";
import StorefrontMoreSheet from "./storefront-more-sheet";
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
 * The storefront shell: desktop header, mobile top-right profile, mobile
 * bottom navigation and the shared menu sheet, for every tenant page.
 *
 * The menu sheet lives here rather than inside the bottom bar so that the
 * desktop header's menu button and the mobile "More" tab open the exact same
 * sheet. Only the chrome is client; everything below it stays server-rendered.
 */
export default function StorefrontChrome({ slug, store }) {
  const pathname = usePathname();

  const { primary } = useTenantTheme();

  const [moreOpen, setMoreOpen] = useState(false);

  if (!slug || isBareRoute(pathname, slug)) return null;

  return (
    <>
      <StorefrontHeader
        slug={slug}
        store={store}
        onOpenMore={() => setMoreOpen(true)}
      />

      {/* Mobile profile, always in the top-right corner. */}
      <div className="fixed right-4 top-4 z-[100] md:hidden">
        <StorefrontAccountButton slug={slug} primaryColor={primary} />
      </div>

      <StorefrontBottomNav slug={slug} onOpenMore={() => setMoreOpen(true)} />

      <StorefrontMoreSheet
        slug={slug}
        store={store}
        open={moreOpen}
        onOpenChange={setMoreOpen}
      />
    </>
  );
}
