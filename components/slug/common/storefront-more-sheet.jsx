"use client";

import Link from "next/link";

import {
  Crown,
  Gift,
  LogIn,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Share2,
  UserRound,
  Wallet,
} from "lucide-react";

import { toast } from "sonner";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { getTenantOrigin, getTenantUrl } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import { useStorefrontSession } from "./storefront-session-provider";

/*
 * Sections of the account screen, reached from the More sheet rather than
 * from the bottom bar itself. Orders/Wallet/Membership/Referrals are `?tab=`
 * deep links into the account page, which already knows how to honour them.
 */
const ACCOUNT_LINKS = [
  { key: "orders", label: "Your orders", icon: Package },
  { key: "wallet", label: "Wallet & points", icon: Wallet },
  { key: "membership", label: "Membership", icon: Crown },
  { key: "referrals", label: "Referrals", icon: Gift },
  { key: "profile", label: "Profile & settings", icon: UserRound },
];

/**
 * The "More" sheet behind the fifth slot of the mobile bottom bar.
 *
 * The account page still owns those sections; this is a shortcut into them
 * plus the handful of store actions a storefront accumulates in the footer
 * (call, WhatsApp, directions, share). Using a sheet rather than a separate
 * page is what keeps the bottom bar to five thumb-sized targets.
 */
export default function StorefrontMoreSheet({
  slug,
  store,
  open,
  onOpenChange,
}) {
  const { primary } = useTenantTheme();

  const { session } = useStorefrontSession();

  const signedIn = Boolean(session?.customer);

  const name = store?.name || "Store";

  const close = () => onOpenChange?.(false);

  /*
   * Share leaves the app, so it needs the canonical origin rather than the
   * relative path `getTenantUrl` returns on a tenant subdomain.
   */
  const shareStore = async () => {
    const url = getTenantOrigin(slug, "/");

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: name, url });
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
    } catch {
      /* user dismissed the share sheet */
    }

    close();
  };

  const actions = [
    store?.phone
      ? {
          key: "call",
          label: "Call store",
          icon: Phone,
          href: `tel:+91-${store.phone}`,
        }
      : null,
    store?.whatsappNumber
      ? {
          key: "whatsapp",
          label: "WhatsApp",
          icon: MessageCircle,
          href: `https://wa.me/${store.whatsappNumber}`,
        }
      : null,
    store?.address
      ? {
          key: "directions",
          label: "Directions",
          icon: MapPin,
          href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${name}, ${store.address}`,
          )}`,
        }
      : null,
  ].filter(Boolean);

  const itemClass =
    "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition hover:bg-neutral-100";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"
      >
        <SheetTitle className="text-left text-base font-bold">
          {name}
        </SheetTitle>

        <SheetDescription className="sr-only">
          Account sections and store actions
        </SheetDescription>

        <div className="mt-4 space-y-1">
          {signedIn ? (
            ACCOUNT_LINKS.map(({ key, label, icon: Icon }) => (
              <Link
                key={key}
                href={getTenantUrl(slug, `/account?tab=${key}`)}
                onClick={close}
                className={itemClass}
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                  style={{
                    background: primary,
                    color: getReadableColor(primary),
                  }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                {label}
              </Link>
            ))
          ) : (
            <Link
              href={getTenantUrl(slug, "/account")}
              onClick={close}
              className={itemClass}
              style={{ color: primary }}
            >
              <LogIn className="h-5 w-5 shrink-0" />
              Sign in or create account
            </Link>
          )}
        </div>

        {/* Share is always offered, even for a store with no phone or
            address on file; the contact actions above it are conditional. */}
        <div className="mt-3 space-y-1 border-t pt-3">
          {actions.map(({ key, label, icon: Icon, href }) => (
            <a
              key={key}
              href={href}
              target={key === "directions" ? "_blank" : undefined}
              rel="noopener noreferrer"
              onClick={close}
              className={itemClass}
            >
              <Icon className="h-4 w-4 shrink-0" style={{ color: primary }} />

              <span>{label}</span>
            </a>
          ))}

          <button type="button" onClick={shareStore} className={itemClass}>
            <Share2 className="h-5 w-5 shrink-0" style={{ color: primary }} />
            <span>Share this store</span>
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
