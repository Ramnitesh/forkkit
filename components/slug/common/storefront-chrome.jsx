"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { usePathname } from "next/navigation";

import { useCart } from "@/lib/storefront/cart-store";

import { useTenantTheme } from "./tenant-theme-provider";
import { applyThemeDraft } from "@/lib/storefront/theme-preview";
import StorefrontHeader from "./storefront-header";
import StorefrontMoreSheet from "./storefront-more-sheet";
import StorefrontCartBar from "./storefront-cart-bar";
import { getActiveSection, getStorefrontPath } from "./storefront-nav";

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
 * menu. Only the chrome is client; everything below it stays server-rendered.
 */
export default function StorefrontChrome({ slug, store: savedStore }) {
  const pathname = usePathname();

  /* Unsaved logo from the Theme Settings preview, if this is that iframe. */
  const { draft } = useTenantTheme();
  const store = useMemo(() => applyThemeDraft(savedStore, draft), [savedStore, draft]);

  const [moreOpen, setMoreOpen] = useState(false);
  /*
   * Invoice pages deliberately drop the storefront chrome so the printout is
   * clean. This is only a render decision - it must NOT short-circuit before
   * the hooks below, or navigating here from a normal storefront page would
   * leave React seeing fewer hooks than the previous render.
   */
  const bare = !slug || isBareRoute(pathname, slug);

  /*
   * Bind the cart to the store this tab is on. The store persists under a
   * per-slug localStorage key, so two stores open in separate tabs keep
   * separate bags instead of overwriting one another. Doing it in the chrome
   * covers every tenant route, including a /cart deep link opened directly.
   */
  const setCartTenant = useCart((state) => state.setTenant);

  useEffect(() => {
    if (!slug || bare) return;

    setCartTenant(slug);
  }, [slug, bare, setCartTenant]);

  /*
   * The header overlays the banner on the storefront home and turns into a
   * solid sticky bar everywhere else. `activeSection` also decides which
   * action the header offers (cart vs booking).
   */
  const activeSection = getActiveSection(pathname, slug);

  /*
   * A link tapped inside the menu navigates (account sections, wishlist). The
   * menu sheet lives in the tenant layout and outlives the route change, so it
   * is closed once the path moves while it is open. The path is recorded when
   * the menu opens, so opening and closing without navigating never trips it.
   */
  const menuPathRef = useRef(null);

  useEffect(() => {
    if (bare || !moreOpen) {
      menuPathRef.current = null;

      return;
    }

    if (menuPathRef.current === null) {
      menuPathRef.current = pathname;

      return;
    }

    if (pathname !== menuPathRef.current) {
      menuPathRef.current = null;

      setMoreOpen(false);
    }
  }, [bare, moreOpen, pathname]);

  /*
   * Every hook above runs on every render, including bare invoice routes.
   * Only the rendered chrome is suppressed here.
   */
  if (bare) return null;

  return (
    <>
      <StorefrontHeader
        slug={slug}
        store={store}
        activeSection={activeSection}
        overlay={activeSection === "home"}
        onOpenMore={() => setMoreOpen(true)}
      />

      {/*
       * The global "View cart" bar. Hidden on the cart page (it would link to
       * itself) and on the booking flow, whose own bottom action owns that
       * space; shown on every other storefront page whenever the cart holds an
       * item, so every template and every add flow has the same way through to
       * checkout.
       */}
      <StorefrontCartBar
        slug={slug}
        hidden={activeSection === "cart" || activeSection === "booking"}
      />

      <StorefrontMoreSheet
        slug={slug}
        store={store}
        open={moreOpen}
        onOpenChange={setMoreOpen}
      />
    </>
  );
}
