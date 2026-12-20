"use client";

import { Menu, UtensilsCrossed } from "lucide-react";
import { scrollToId } from "./hotel-helpers";

/* Sticky section links under the gallery. */
export default function PropertyNav({
  t,
  sections,
  menuProducts,
  setPropertyMenuOpen,
  setMenuSheetOpen,
}) {
  return (
    <div className="sticky top-14 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-3 md:px-4">
        <button
          type="button"
          onClick={() => setPropertyMenuOpen(true)}
          className="flex items-center gap-2 py-3 text-sm font-bold text-slate-700 md:hidden"
        >
          <Menu className="h-4 w-4" />
          Property menu
        </button>

        <nav className="hidden gap-6 overflow-x-auto md:flex">
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              onClick={(event) => {
                event.preventDefault();
                scrollToId(section.id);
              }}
              className="shrink-0 border-b-2 border-transparent py-3 text-sm font-semibold text-slate-500 transition hover:border-slate-900 hover:text-slate-900"
            >
              {section.label}
            </a>
          ))}
        </nav>

        {menuProducts.length > 0 && (
          <button
            type="button"
            onClick={() => setMenuSheetOpen(true)}
            className="ml-auto hidden items-center gap-2 py-3 text-sm font-bold md:flex"
            style={{ color: t.primaryColor || "#1e293b" }}
          >
            <UtensilsCrossed className="h-4 w-4" />
            Food menu
          </button>
        )}
      </div>
    </div>
  );
}
