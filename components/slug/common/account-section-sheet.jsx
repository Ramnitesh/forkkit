"use client";

import { ChevronDown } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import {
  getAccountSectionLabel,
  MembershipTab,
  OrdersTab,
  ProfileTab,
  ReferralsTab,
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
 * Each section shows only its own content — there is deliberately no shared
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

          {section === "referrals" && <ReferralsTab slug={slug} />}

          {section === "profile" && customer && (
            <ProfileTab customer={customer} onSaved={() => {}} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
