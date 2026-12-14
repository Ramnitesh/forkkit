import {
  CalendarDays,
  Home,
  Scissors,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";

import { supportsBookings, supportsOrders } from "@/lib/business/business-capabilities";
import { getTenantUrl } from "@/lib/business/navigation";
import { isServiceTemplate } from "@/lib/catalog/product-types";

/*
 * The storefront's primary destinations, shared by the desktop header and the
 * mobile bottom bar so the two can never disagree about what the store offers.
 *
 * The list is capability-driven, not template-hardcoded:
 *
 *   - Home is always there, and always points at the storefront itself.
 *   - Product businesses get a "Menu" (`/order`); salons and spas get
 *     "Services" (`/services`) instead, because a service is not a menu.
 *   - Book appears only when booking is actually available (feature on plus
 *     resources or a booking template), so no tab leads to a dead form.
 *   - Cart is always last of the real destinations; a badge is drawn from the
 *     shared cart store by whichever component renders it.
 *
 * `getActiveSection` and `getStorefrontPath` are here too because the header,
 * the bottom bar and the chrome all need to agree on which section a URL is
 * in. They match on the path *after* the `/t/<slug>` prefix, so a store
 * reached on a tenant subdomain (`/cart`) highlights the same tab as the same
 * store reached on the main domain (`/t/<slug>/cart`).
 */

/*
 * Window event the More sheet dispatches when a customer taps an account
 * section. The sheet is global (mounted by the chrome), so it cannot call into
 * the account page's state directly; the event lets the account page react
 * when it is already mounted, while the accompanying navigation still handles
 * arriving from any other page.
 */
export const ACCOUNT_TAB_EVENT = "storefront:account-tab";

export function getStorefrontNav(
  slug,
  template,
  bookingAvailable = supportsBookings(template),
) {
  const normalizedTemplate = String(template || "").toLowerCase();

  const isService = isServiceTemplate(template);
  const hasOrders = !isService && supportsOrders(template);
  const hasBookings = bookingAvailable;

  /*
   * Retail-style businesses keep the same order/cart flow as food, but
   * "Menu" reads wrong in a boutique - the label follows the catalogue.
   */
  const isShop = [
    "retail",
    "boutique",
    "florist",
    "florist_shop",
    "stationery",
    "local_services",
  ].includes(normalizedTemplate);

  const items = [
    {
      key: "home",
      label: "Home",
      icon: Home,
      path: "",
      href: getTenantUrl(slug, ""),
    },
  ];

  if (isService) {
    items.push({
      key: "services",
      label: "Services",
      icon: Scissors,
      path: "/services",
      href: getTenantUrl(slug, "/services"),
    });
  } else if (hasOrders) {
    items.push({
      key: "menu",
      label: isShop ? "Shop" : "Menu",
      icon: isShop ? ShoppingBag : UtensilsCrossed,
      path: "/order",
      href: getTenantUrl(slug, "/order"),
    });
  }

  if (hasBookings) {
    /*
     * A hotel books rooms rather than a vague "appointment", so the tab
     * says what it does.
     */
    const isStay = ["hotel", "guest_house"].includes(normalizedTemplate);

    items.push({
      key: "booking",
      label: isStay ? "Rooms" : "Book",
      icon: CalendarDays,
      path: "/booking",
      href: getTenantUrl(slug, "/booking"),
    });
  }

  items.push({
    key: "cart",
    label: "Cart",
    icon: ShoppingBag,
    path: "/cart",
    href: getTenantUrl(slug, "/cart"),
    badge: true,
  });

  return items;
}

/*
 * Routes that belong to a nav section. None of these is a prefix of another,
 * so the order does not matter.
 */
const SECTION_PATHS = [
  ["menu", "/order"],
  ["services", "/services"],
  ["booking", "/booking"],
  ["cart", "/cart"],
  ["account", "/account"],
];

/**
 * The storefront-relative path for a pathname, with the `/t/<slug>` prefix and
 * any trailing slash removed. Returns "/" for the storefront home.
 */
export function getStorefrontPath(pathname, slug) {
  if (!pathname) return "/";

  const escaped = String(slug || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const path = pathname
    .replace(new RegExp(`^/t/${escaped}`), "")
    .replace(/\/$/, "");

  return path || "/";
}

/**
 * The nav key the current route belongs to, or null for a page outside the
 * primary destinations (`/product/[id]`, `/membership`, `/invoice`). A null
 * simply means no bottom-bar or header link is highlighted.
 */
export function getActiveSection(pathname, slug) {
  const path = getStorefrontPath(pathname, slug);

  if (path === "/") return "home";

  const match = SECTION_PATHS.find(
    ([, base]) => path === base || path.startsWith(`${base}/`),
  );

  return match ? match[0] : null;
}
