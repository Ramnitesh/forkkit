"use client";

import { useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { MoreHorizontal } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";

import StorefrontMoreSheet from "./storefront-more-sheet";
import { getActiveSection, getStorefrontNav } from "./storefront-nav";

/**
 * The mobile bottom navigation.
 *
 * One fixed, thumb-reachable bar shared by every storefront page, so a
 * customer can always move between the store's real destinations no matter
 * how deep a product or the cart took them. The fifth slot opens the More
 * sheet rather than a sixth destination, which keeps every target wide enough
 * to hit.
 *
 * Capability-driven: a store with no bookings simply has one fewer tab, and
 * the grid is sized from the list rather than hardcoded to five columns.
 */
export default function StorefrontBottomNav({ slug, store }) {
  const pathname = usePathname();

  const { primary, template } = useTenantTheme();

  const { items } = useCart();

  const [moreOpen, setMoreOpen] = useState(false);

  const section = getActiveSection(pathname, slug);

  const nav = getStorefrontNav(slug, template);

  const totalItems = items.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  const columns = nav.length + 1; /* + More */

  const readColor = getReadableColor(primary);

  return (
    <>
      <nav
        aria-label="Store navigation"
        className="fixed bottom-0 left-0 right-0 z-[100] border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div
          className="grid"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {nav.map(({ key, label, icon: Icon, href, badge }) => {
            const active = section === key;

            const count = badge ? totalItems : 0;

            return (
              <Link
                key={key}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2 text-[10px] font-semibold transition ${
                  active ? "" : "text-muted-foreground"
                }`}
                style={
                  active
                    ? {
                        background: primary,
                        color: readColor,
                        borderRadius: "0.75rem",
                        margin: "0.25rem",
                        padding: "0.5rem 0",
                      }
                    : undefined
                }
              >
                <span className="relative">
                  <Icon className="h-5 w-5 shrink-0" />

                  {count > 0 && (
                    <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                      {count}
                    </span>
                  )}
                </span>

                <span className="leading-none">{label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More"
            className="flex flex-col items-center gap-1 py-2 text-[10px] font-semibold text-muted-foreground transition"
          >
            <MoreHorizontal className="h-5 w-5 shrink-0" />
            <span className="leading-none">More</span>
          </button>
        </div>
      </nav>

      <StorefrontMoreSheet
        slug={slug}
        store={store}
        open={moreOpen}
        onOpenChange={setMoreOpen}
      />
    </>
  );
}
