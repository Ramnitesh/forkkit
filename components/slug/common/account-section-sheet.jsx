"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { ChevronDown } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";

import {
  getAccountSectionLabel,
  AddressesTab,
  MembershipTab,
  OrdersTab,
  ProfileTab,
  CouponsTab,
  WalletTab,
} from "./account-sections";
import { useStorefrontSession } from "./storefront-session-provider";

/**
 * One account section, opened as a bottom sheet over the profile menu.
 *
 * Phone-only: on desktop the menu rows deep-link into the account page instead.
 * The chrome keeps the menu sheet mounted while this is open, so the down-arrow
 * at the top-left closes only this sheet and reveals the menu again rather than
 * dropping the customer out of the flow entirely.
 *
 * Each section shows only its own content - there is deliberately no shared
 * identity header here, and no sign-out; that lives at the foot of the menu.
 */
export default function AccountSectionSheet({
  slug,
  section,
  open,
  onOpenChange,
}) {
  const { template } = useTenantTheme();

  const { session } = useStorefrontSession();

  const pathname = usePathname();

  /*
   * The route the sheet was opened on.
   *
   * The chrome that owns this sheet lives in the tenant layout, so it
   * outlives a route change: tapping "View order details" (or an invoice
   * link) inside the sheet swaps the page underneath while `section` stays
   * "orders", leaving the sheet mounted on top of the new screen - the tap
   * looked dead. Closing the moment the path changes hands the new page
   * back, and covers every in-sheet link rather than only the one known
   * today.
   */
  const openedAtPathRef = useRef(null);

  useEffect(() => {
    if (!open) {
      openedAtPathRef.current = null;

      return;
    }

    if (openedAtPathRef.current === null) {
      openedAtPathRef.current = pathname;

      return;
    }

    if (pathname !== openedAtPathRef.current) {
      openedAtPathRef.current = null;

      onOpenChange(false);
    }
  }, [open, pathname, onOpenChange]);

  const customer = session?.customer
    ? { ...session.customer, _slug: slug }
    : null;

  if (!section) return null;

  const title = getAccountSectionLabel(section, template);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        className="flex h-[100dvh] max-h-[100dvh] flex-col gap-0 rounded-none p-0"
      >
        <div className="flex shrink-0 items-center gap-3 border-b px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Back to menu"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full transition hover:bg-neutral-100"
          >
            <ChevronDown className="h-5 w-5" />
          </button>

          <SheetTitle className="text-base font-bold">{title}</SheetTitle>

          <SheetDescription className="sr-only">
            Your {title.toLowerCase()} details
          </SheetDescription>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain bg-neutral-50 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {section === "orders" && <OrdersTab slug={slug} />}

          {section === "wallet" && customer && (
            <WalletTab customer={customer} slug={slug} />
          )}
          {section === "membership" && <MembershipTab slug={slug} />}

          {section === "coupons" && <CouponsTab slug={slug} />}

          {section === "addresses" && customer && (
            <AddressesTab
              customer={customer}
              slug={slug}
              onSaved={() => {}}
            />
          )}

          {section === "profile" && customer && (
            <ProfileTab customer={customer} onSaved={() => {}} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
