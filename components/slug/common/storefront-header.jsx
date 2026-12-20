"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Heart, ShoppingBag, Store } from "lucide-react";
import { useCart } from "@/lib/storefront/cart-store";
import { useWishlistStore } from "@/lib/storefront/wishlist-store";
import { getDefaultAddress } from "@/lib/core/addresses";
import { getTenantUrl } from "@/lib/business/navigation";
import { toDisplayName } from "@/lib/core/display-name";
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { getReadableColor } from "@/lib/utils";
import {
  isAlwaysOpenTemplate,
  canUseStorefrontBookings,
  getRecordCapabilities,
  supportsDelivery,
  supportsWishlist,
} from "@/lib/business/business-capabilities";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import StorefrontAccountButton from "./storefront-account-button";
import { useStorefrontSession } from "./storefront-session-provider";
import { NotificationMenu } from "./notification-menu";
import { PushPrompt } from "./push-prompt";
import { useStoreHoursLabel } from "./use-store-hours-label";
import { useStorefrontNotifications } from "./use-storefront-notifications";

/**
 * The storefront header, on every breakpoint.
 *
 * The store identity sits on the left; a page-appropriate action and the
 * profile button sit on the right. The profile button is the single entry
 * point to the menu - there is no separate hamburger - so this file stays the
 * only place the top-right cluster is defined.
 *
 * On the storefront home the bar overlays the cover image (`overlay`): it is
 * taken out of flow, painted transparent, and given a soft dark gradient so
 * the white controls stay readable over an arbitrary banner. As soon as the
 * page scrolls, the banner is behind us and the bar turns solid - otherwise
 * the white controls would sit on the white page underneath.
 *
 * The right-hand action follows the page: a wishlist shortcut on
 * retail/lifestyle storefronts, a cart by default, a booking shortcut on the
 * cart page itself (where the cart would be redundant), and only the profile
 * button when the store has neither.
 */
export default function StorefrontHeader({
  slug,
  store,
  onOpenMore,
  activeSection,
  overlay = false,
}) {
  const { primary, template, industry, storefrontPro, bookingsEnabled } =
    useTenantTheme();

  const { items } = useCart();

  const { ids: wishlistIds } = useWishlistStore(slug);

  const wishlistCount = wishlistIds.length;

  /*
   * The signed-in customer's default address, shown under the store name on
   * delivery storefronts so a returning shopper can see where their last order
   * is going before they open the cart. Read from the shared session (which the
   * layout already hydrates) rather than a separate fetch.
   */
  const { session } = useStorefrontSession();

  const defaultAddress = getDefaultAddress(session?.customer?.addresses);
  const inbox = useStorefrontNotifications({ slug, session });
  const { pushPromptOpen } = inbox;

  const showDeliveryAddress =
    Boolean(defaultAddress) && supportsDelivery(template);

  const totalItems = items.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  const name = toDisplayName(store?.name) || "Store";

  /*
   * Retail / lifestyle gets a wishlist shortcut beside the cart. The decision
   * follows the business type (industry), not the resolved template slug:
   * boutique, florist and stationery each have their own template but are
   * retail shops all the same, so a `template === "retail"` check would hide
   * their heart. Both identity fields come from the tenant theme, already
   * resolved by the layout.
   */
  const canUseWishlist = storefrontPro && supportsWishlist(template, industry);

  /*
   * The overlay header is only legible while the banner is behind it. Track the
   * scroll position so it can turn solid the moment the page moves.
   */
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!overlay) return undefined;

    const onScroll = () => setScrolled(window.scrollY > 16);

    onScroll();

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);

  /*
   * Over the banner the bar is transparent with white text. Everywhere else
   * it is solid in the store's primary colour, and every foreground colour
   * (text, icons, borders, hovers) follows getReadableColor so any brand
   * colour stays legible.
   */
  const onBanner = overlay && !scrolled;
  const barColor = primary || "#111827";
  const fg = getReadableColor(barColor);
  const fgIsLight = fg === "#ffffff";
  const lightText = onBanner || fgIsLight;

  /*
   * Today's opening hours, shown under the name. Resolved after mount so the
   * server-rendered HTML never disagrees with the browser's clock across a
   * timezone or a midnight boundary. Stores with no hours configured get no
   * subtitle rather than a misleading "Closed today".
   */
  const businessHours = store?.businessHours || null;

  /*
   * Always-open industries (retail, hotels) hide the hours subtitle unless a
   * 24-hour schedule is explicitly configured - in that case showing
   * "Open 24 hours" under the name is useful rather than noise.
   */
  const hideHours =
    isAlwaysOpenTemplate(template) || isAlwaysOpenTemplate(industry);

  const hasBookingsFeature =
    bookingsEnabled ||
    (Array.isArray(store?.enabledModules) &&
      store.enabledModules.includes(BOOKINGS_KEY));
  const canBook = canUseStorefrontBookings({
    bookingsEnabled: hasBookingsFeature,
  });
  const recordCapabilities = getRecordCapabilities(template);
  const hoursLabel = useStoreHoursLabel({
    businessHours,
    canBook,
    recordCapabilities,
  });

  const onCartPage = activeSection === "cart";
  const showCart = !onCartPage;

  const showBooking =
    onCartPage &&
    canUseStorefrontBookings({ bookingsEnabled: hasBookingsFeature });

  const iconButton = `grid h-10 w-10 shrink-0 place-items-center rounded-full transition ${
    onBanner
      ? "text-white hover:bg-white/15"
      : fgIsLight
        ? "hover:bg-white/15"
        : "hover:bg-black/10"
  }`;

  const solidBorder = fgIsLight ? "border-white/15" : "border-black/10";

  const headerClass = overlay
    ? onBanner
      ? "fixed inset-x-0 top-0 z-[100] bg-gradient-to-b from-black/60 via-black/30 to-transparent"
      : `fixed inset-x-0 top-0 z-[100] border-b ${solidBorder}`
    : `sticky top-0 z-[100] border-b ${solidBorder}`;

  const headerStyle = onBanner
    ? undefined
    : { background: barColor, color: fg };

  return (
    <>
      <header className={headerClass} style={headerStyle}>
        <div className="mx-auto flex min-h-14 max-w-7xl items-center gap-2 px-3 py-2 md:px-4">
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
                className={`h-8 w-8 shrink-0 rounded-full object-cover ${onBanner ? "ring-2 ring-white/80" : fgIsLight ? "ring-2 ring-white/60" : "ring-2 ring-black/20"}`}
              />
            ) : (
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                style={{
                  background: onBanner ? barColor : fg,
                  color: onBanner ? fg : barColor,
                }}
              >
                <Store className="h-4 w-4" />
              </span>
            )}

            <span className="flex min-w-0 flex-col">
              <span
                className={`max-w-[8rem] truncate text-sm font-black leading-tight sm:max-w-[12rem] ${onBanner ? "text-white" : ""}`}
              >
                {name}
              </span>

              {showDeliveryAddress && hoursLabel !== "Open 24 hours" && (
                <span
                  className={`max-w-[8rem] truncate text-[11px] leading-tight sm:max-w-[12rem] ${onBanner ? "text-white/80" : "opacity-80"}`}
                  title={defaultAddress.line}
                >
                  Deliver to {defaultAddress.line}
                </span>
              )}

              {hoursLabel &&
                ((!showDeliveryAddress && !hideHours) ||
                  hoursLabel === "Open 24 hours") && (
                  <span
                    className={`whitespace-normal break-words text-[11px] leading-tight ${onBanner ? "text-white/80" : "opacity-80"}`}
                  >
                    {hoursLabel}
                  </span>
                )}
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {canUseWishlist && (
              <Link
                href={getTenantUrl(slug, "/wishlist")}
                aria-label="Your wishlist"
                className={`relative ${iconButton}`}
              >
                <Heart className="h-5 w-5" />

                {wishlistCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>
            )}

            {showCart && (
              <Link
                href={getTenantUrl(slug, "/cart")}
                aria-label="Your cart"
                className={`relative ${iconButton}`}
              >
                <ShoppingBag className="h-5 w-5" />

                {totalItems > 0 && (
                  <span
                    className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold"
                    style={{
                      background: onBanner ? barColor : fg,
                      color: onBanner ? fg : barColor,
                    }}
                  >
                    {totalItems}
                  </span>
                )}
              </Link>
            )}

            {showBooking && (
              <Link
                href={getTenantUrl(slug, "/booking")}
                aria-label="Book an appointment"
                className={iconButton}
              >
                <CalendarDays className="h-5 w-5" />
              </Link>
            )}

            {session?.token && (
              <NotificationMenu
                slug={slug}
                inbox={inbox}
                iconButton={iconButton}
              />
            )}

            <StorefrontAccountButton
              primaryColor={primary}
              light={lightText}
              onPress={onOpenMore}
            />
          </div>
        </div>
      </header>
      {pushPromptOpen && <PushPrompt inbox={inbox} />}
    </>
  );
}
