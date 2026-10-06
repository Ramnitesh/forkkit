"use client";

import Link from "next/link";

import { Crown, Gift, LogIn, Package, UserRound, Wallet } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import { getStorefrontNav } from "./storefront-nav";
import { useStorefrontSession } from "./storefront-session-provider";

/*
 * The signed-in sections of the account screen. Profile is not repeated here;
 * it owns the identity header at the top of the sheet and the sign-out control
 * lives inside it.
 */
const ACCOUNT_LINKS = [
  { key: "orders", label: "Your orders", icon: Package },
  { key: "wallet", label: "Wallet & points", icon: Wallet },
  { key: "membership", label: "Membership", icon: Crown },
  { key: "referrals", label: "Referrals", icon: Gift },
];

/**
 * The storefront menu sheet.
 *
 * Opened from the "More" tab in the mobile bottom bar and from the top-left
 * menu button in the desktop header, so both breakpoints share one menu. It
 * slides in from the right.
 *
 * The profile identity sits at the very top, followed by the signed-in account
 * sections, then the store's own destinations (Home / Menu / Book / Cart). The
 * account links deep-link with `?tab=`; while already on the account page the
 * URL change alone would not remount the page, so they also dispatch
 * `storefront:account-tab` for it to switch in place.
 */
export default function StorefrontMoreSheet({
  slug,
  store,
  open,
  onOpenChange,
}) {
  const { primary, template } = useTenantTheme();

  const { session } = useStorefrontSession();

  const customer = session?.customer || null;

  const initial = (customer?.name || "").trim().charAt(0).toUpperCase();

  const nav = getStorefrontNav(slug, template);

  const close = () => onOpenChange(false);

  const itemClass =
    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-neutral-100";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full max-w-xs flex-col gap-0 p-0 sm:max-w-sm"
      >
        <SheetTitle className="sr-only">
          {store?.name ? `${store.name} menu` : "Store menu"}
        </SheetTitle>

        <SheetDescription className="sr-only">
          Your account and store navigation.
        </SheetDescription>

        {/* Profile always sits at the top of the menu. */}
        <Link
          href={getTenantUrl(slug, "/account?tab=profile")}
          onClick={() => {
            window.dispatchEvent(
              new CustomEvent("storefront:account-tab", {
                detail: "profile",
              }),
            );

            close();
          }}
          className="flex items-center gap-3 border-b px-4 py-4"
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-semibold"
            style={{ background: primary, color: getReadableColor(primary) }}
          >
            {customer?.name ? initial : <UserRound className="h-5 w-5" />}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">
              {customer?.name || "Your profile"}
            </span>

            <span className="block truncate text-xs text-muted-foreground">
              {customer
                ? customer.phone || "View account"
                : "Sign in or create an account"}
            </span>
          </span>
        </Link>

        <div className="flex-1 overflow-y-auto p-2">
          {!customer && (
            <Link
              href={getTenantUrl(slug, "/account")}
              onClick={close}
              className={itemClass}
            >
              <LogIn className="h-4 w-4 shrink-0" />

              <span>Sign in</span>
            </Link>
          )}

          {customer && (
            <>
              <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Your account
              </p>

              {ACCOUNT_LINKS.map(({ key, label, icon: Icon }) => (
                <Link
                  key={key}
                  href={getTenantUrl(slug, `/account?tab=${key}`)}
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent("storefront:account-tab", {
                        detail: key,
                      }),
                    );

                    close();
                  }}
                  className={itemClass}
                >
                  <Icon
                    className="h-4 w-4 shrink-0"
                    style={{ color: primary }}
                  />

                  <span>{label}</span>
                </Link>
              ))}
            </>
          )}

          <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Browse
          </p>

          {nav.map(({ key, label, icon: Icon, href }) => (
            <Link key={key} href={href} onClick={close} className={itemClass}>
              <Icon className="h-4 w-4 shrink-0" style={{ color: primary }} />

              <span>{label}</span>
            </Link>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
