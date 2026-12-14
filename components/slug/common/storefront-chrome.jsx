"use client";

import { useEffect, useRef, useState } from "react";

import { usePathname } from "next/navigation";

import { useCart } from "@/lib/storefront/cart-store";

import StorefrontHeader from "./storefront-header";
import StorefrontMoreSheet from "./storefront-more-sheet";
import StorefrontCartBar from "./storefront-cart-bar";
import AccountSectionSheet from "./account-section-sheet";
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

  /*
   * Whether a section is stacked on the menu, readable synchronously from the
   * menu's close handler. Closing a nested sheet makes Radix dismiss the whole
   * layer stack on some pointer paths, which would tear the menu down too; the
   * ref lets that handler ignore a close that arrives while a section is open.
   * It is cleared one frame after the section closes so the menu can then be
   * dismissed normally, but not in the same tick as the section's unmount.
   */
  const sectionOpenRef = useRef(false);
  const clearFrameRef = useRef(null);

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

  const openSection = (key) => {
    /* A section was opened again before the last one's clear frame ran. */
    if (clearFrameRef.current !== null) {
      window.cancelAnimationFrame(clearFrameRef.current);
      clearFrameRef.current = null;
    }

    sectionOpenRef.current = true;
    setSection(key);
  };

  const closeSection = () => {
    setSection(null);

    /*
     * Hold the ref for one more frame. If the section's unmount also makes the
     * menu report a close, that report lands in the same frame and is ignored.
     */
    if (typeof window === "undefined") {
      sectionOpenRef.current = false;
      return;
    }

    clearFrameRef.current = window.requestAnimationFrame(() => {
      clearFrameRef.current = null;
      sectionOpenRef.current = false;
    });
  };

  /*
   * A link tapped inside an open section navigates - "View order details"
   * (and invoice links that aren't on the bare route list) being the common
   * one. The section sheet already closes itself when the path changes, but
   * this menu beneath it did not, and on a phone the menu fills the entire
   * viewport: the new screen loaded underneath while the customer still saw
   * the Profile menu, which reads as a dead tap - "the details never open".
   *
   * So once the path moves while this menu is open, both layers come down
   * together. The path is recorded when the menu opens, so opening and
   * closing sections without navigating (the normal case) never trips it.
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

      closeSection();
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
        onOpenChange={(next) => {
          /*
           * The down-arrow on a section closes only that section; the menu it
           * was stacked on must survive. Ignore a close that arrives while a
           * section is still open.
           */
          if (!next && sectionOpenRef.current) return;

          setMoreOpen(next);

          /* Leaving the menu closes whatever section is stacked on it. */
          if (!next) closeSection();
        }}
        onSelect={openSection}
      />

      <AccountSectionSheet
        slug={slug}
        section={section}
        open={Boolean(section)}
        onOpenChange={(next) => {
          if (!next) closeSection();
        }}
      />
    </>
  );
}
