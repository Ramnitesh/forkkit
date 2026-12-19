"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/*
 * One main menu with sub menus under it (Customer Hub > Customers, Wallet, ...).
 *
 * Wide sidebar: it opens by itself when the page you are on belongs to it, and can be
 * folded by hand. Icon-only (compact) sidebar: only the main menu's icon is shown, and
 * clicking it opens a small menu beside the sidebar listing the sub menus.
 *
 * The two forms are switched with CSS (the same `compact` flag the rest of the sidebar uses),
 * so the phone drawer, which is never compact, always gets the wide form.
 *
 * items: [{ href, icon, label }]; children: the same items as full sidebar links.
 */
export default function NavGroup({ icon: Icon, label, active, items, pathname, children }) {
  const [open, setOpen] = useState(active);

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  const toneClass = active ? "text-primary font-semibold" : "text-muted-foreground hover:bg-muted hover:text-foreground";
  const row = "flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors";

  return (
    <div>
      {/* Wide sidebar */}
      <div className="lg:group-data-[compact=true]/shell:hidden">
        <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className={`${row} ${toneClass}`}>
          <Icon className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
          )}
        </button>
        {open && <div className="mt-1 space-y-1">{children}</div>}
      </div>

      {/* Icon-only sidebar: a menu beside it */}
      <div className="hidden lg:group-data-[compact=true]/shell:block">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button type="button" title={label} aria-label={label} className={`${row} justify-center px-0 ${toneClass}`}>
              <Icon className="h-4 w-4 shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" sideOffset={8} className="min-w-[11rem]">
            {items.map(({ href, icon: ItemIcon, label: text }) => {
              const here = pathname === href || pathname?.startsWith(`${href}/`);
              return (
                <DropdownMenuItem key={href} asChild className={`py-2 ${here ? "bg-primary/10 font-semibold text-primary" : ""}`}>
                  <Link href={href}>
                    <ItemIcon className="h-4 w-4" />
                    {text}
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
