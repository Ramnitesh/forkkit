"use client";

import { useState } from "react";

import { usePathname } from "next/navigation";

import StorefrontHeader from "./storefront-header";
import StorefrontMoreSheet from "./storefront-more-sheet";
import AccountSectionSheet from "./account-section-sheet";
import { getStorefrontPath } from "./storefront-nav";

/*
 * Routes that must not carry storefront navigation.
 *
 * `/invoice/[id]` is meant to be printed, where a sticky header and a menu
 * button would appear on every page of the output. Matched on the path after
 * the `/t/<slug>` prefix so a store on a tenant subdomain (`/invoice`) is
 * treated the same as one reached at `/t/<slug>/invoice`.
 */
const BARE_ROUTES = ["/invoice"];

function isBareRoute(pathname, slug) {
  const path = getStorefrontPath(pathname, slug);

  return BARE_ROUTES.some(
    (route) => path === route || path.startsWith(`${route}/`),
  );
}

/**
 * The storefront shell: one sticky header at every breakpoint plus the profile
 * menu and its nested account-section sheet.
 *
 * The header's profile button opens the menu. The menu is the parent layer and
 * stays mounted while a section is open, so on a phone the section's bottom
 * sheet can be dismissed back to the menu rather than the page. Only the chrome
 * is client; everything below it stays server-rendered.
 */
export default function StorefrontChrome({ slug, store }) {
  const pathname = usePathname();

  const [moreOpen, setMoreOpen] = useState(false);
  const [section, setSection] = useState(null);

  if (!slug || isBareRoute(pathname, slug)) return null;

  return (
    <>
      <StorefrontHeader
        slug={slug}
        store={store}
        onOpenMore={() => setMoreOpen(true)}
      />

      <StorefrontMoreSheet
        slug={slug}
        store={store}
        open={moreOpen}
        onOpenChange={(next) => {
          setMoreOpen(next);

          /* Leaving the menu closes whatever section is stacked on it. */
          if (!next) setSection(null);
        }}
        onSelect={(key) => setSection(key)}
      />

      <AccountSectionSheet
        slug={slug}
        section={section}
        open={Boolean(section)}
        onOpenChange={(next) => {
          if (!next) setSection(null);
        }}
      />
    </>
  );
}
