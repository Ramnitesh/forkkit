"use client";

import Link from "next/link";

import { ChevronRight, Heart, LogOut, Pencil, UserRound } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { getTenantUrl } from "@/lib/business/navigation";
import { normalizePhone } from "@/lib/core/phone";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { supportsWishlist } from "@/lib/business/business-capabilities";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { useIsMobile } from "@/hooks/use-mobile";

import { CustomerQrAction } from "./account/customer-qr-action";
import { getMenuSections } from "./account-sections";
import { useStorefrontSession } from "./storefront-session-provider";

/**
 * The profile menu - the parent navigation layer.
 *
 * Opened by the top-right profile button and nothing else. It is a right-side
 * sheet on every screen; on a phone it grows to fill the viewport rather than
 * a narrow drawer, because there is no room to show it beside the page.
 *
 * The signed-in rows switch sections. On a phone each row opens that section in
 * the bottom sheet owned by the chrome, which keeps this menu mounted
 * underneath so closing the section returns here. On desktop the rows are plain
 * links into `/account?tab=…`, which is where the sections have always lived.
 *
 * Signed out, the only row is Sign in; the chrome raises the OTP sheet instead
 * of ever showing an empty menu.
 */
export default function StorefrontMoreSheet({
  slug,
  open,
  onOpenChange,
  onSelect,
}) {
  const { primary, template, industry, storefrontPro } = useTenantTheme();

  const { session, signOut } = useStorefrontSession();

  const isMobile = useIsMobile();

  const customer = session?.customer || null;

  const initial = (customer?.name || "").trim().charAt(0).toUpperCase();

  const close = () => onOpenChange(false);

  const sections = getMenuSections(template);

  /*
   * The wishlist is a page of its own (ids only, resolved live against the
   * catalogue), so it belongs in the menu as a plain link rather than an
   * account section. Matches the header heart: retail/lifestyle only, decided
   * by the business type (industry) so boutique, florist and stationery shops
   * - which each have their own template - still see it.
   */
  const canUseWishlist = storefrontPro && supportsWishlist(template, industry);

  const itemClass =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-neutral-100";

  /*
   * One row of the menu. On a phone it asks the chrome to open the section's
   * bottom sheet and leaves this menu open; on desktop it follows the deep
   * link, dispatching the tab event so the account screen switches in place
   * when it is already mounted.
   */
  const openSection = (key) => {
    if (isMobile) {
      onSelect?.(key);

      return;
    }

    window.dispatchEvent(
      new CustomEvent("storefront:account-tab", { detail: key }),
    );

    close();
  };

  const SectionRow = ({ sectionKey, label, Icon }) => {
    const content = (
      <>
        <Icon
          className="h-4 w-4 shrink-0"
          style={{ color: getReadableTextColor(primary, "#ffffff") }}
        />

        <span className="flex-1">{label}</span>

        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </>
    );

    if (isMobile) {
      return (
        <button
          type="button"
          onClick={() => openSection(sectionKey)}
          className={itemClass}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        href={getTenantUrl(slug, `/account?tab=${sectionKey}`)}
        onClick={() => openSection(sectionKey)}
        className={itemClass}
      >
        {content}
      </Link>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full max-w-none flex-col gap-0 p-0 sm:max-w-none md:max-w-sm"
      >
        <div className="shrink-0 border-b px-4 pb-3 pt-4">
          <SheetTitle className="text-base font-bold">Profile</SheetTitle>

          <SheetDescription className="sr-only">
            Your account sections
          </SheetDescription>
        </div>

        {/*
         * Who is signed in, kept at the very top of the menu.
         *
         * The identity and its one action share a card: avatar, name and phone
         * above, "Edit profile" below. That button is the menu's Profile entry
         * now, so the row list below no longer carries one.
         */}
        <div className="flex-1 overflow-y-auto p-2">
          {customer ? (
            <div className="rounded-xl border bg-white p-3">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-semibold"
                  style={{
                    background: primary,
                    color: getReadableColor(primary),
                  }}
                >
                  {customer.name ? initial : <UserRound className="h-5 w-5" />}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {customer.name || "Guest"}
                  </span>

                  <span className="block truncate text-xs text-muted-foreground">
                    {customer.phone
                      ? normalizePhone(customer.phone)
                      : "View account"}
                  </span>
                </span>

                <CustomerQrAction
                  slug={slug}
                  customer={customer}
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition hover:bg-neutral-100"
                />
              </div>

              {isMobile ? (
                <button
                  type="button"
                  onClick={() => openSection("profile")}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition hover:bg-neutral-100"
                >
                  <Pencil className="h-4 w-4 shrink-0" />
                  Edit profile
                </button>
              ) : (
                <Link
                  href={getTenantUrl(slug, "/account?tab=profile")}
                  onClick={() => openSection("profile")}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition hover:bg-neutral-100"
                >
                  <Pencil className="h-4 w-4 shrink-0" />
                  Edit profile
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="flex w-full items-center gap-3 border-b px-3 py-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-semibold"
                  style={{
                    background: primary,
                    color: getReadableColor(primary),
                  }}
                >
                  <UserRound className="h-5 w-5" />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    Guest
                  </span>

                  <span className="block truncate text-xs text-muted-foreground">
                    Not signed in
                  </span>
                </span>
              </div>

              <Link
                href={getTenantUrl(slug, "/account")}
                onClick={close}
                className={`${itemClass} mt-1`}
              >
                <UserRound
                  className="h-4 w-4 shrink-0"
                  style={{ color: getReadableTextColor(primary, "#ffffff") }}
                />

                <span className="flex-1">Sign in</span>

                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </>
          )}

          {canUseWishlist && (
            <Link
              href={getTenantUrl(slug, "/wishlist")}
              onClick={close}
              className={`${itemClass} mt-1`}
            >
              <Heart
                className="h-4 w-4 shrink-0"
                style={{ color: getReadableTextColor(primary, "#ffffff") }}
              />

              <span className="flex-1">My wishlist</span>

              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          )}

          {customer && (
            <div className="mt-1 space-y-0.5">
              {sections.map(({ key, label, icon }) => (
                <SectionRow
                  key={key}
                  sectionKey={key}
                  label={label}
                  Icon={icon}
                />
              ))}
            </div>
          )}
        </div>

        {/* Sign out stays fixed at the bottom of the menu - nowhere else. */}
        {customer && (
          <div className="shrink-0 border-t p-3">
            <button
              type="button"
              onClick={() => {
                signOut();
                close();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
