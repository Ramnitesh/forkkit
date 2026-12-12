"use client";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ChevronRight, UtensilsCrossed } from "lucide-react";
import { scrollToId } from "./hotel-helpers";

/* Section links on small screens. */
export default function PropertyMenuSheet({
  t,
  sections,
  menuProducts,
  propertyMenuOpen,
  setPropertyMenuOpen,
  setMenuSheetOpen,
}) {
  return (
    <Sheet open={propertyMenuOpen} onOpenChange={setPropertyMenuOpen}>
      <SheetContent
        side="right"
        className="flex w-full flex-col overflow-y-auto sm:max-w-sm"
      >
        <SheetTitle className="text-base font-bold">Property menu</SheetTitle>

        <SheetDescription className="sr-only">
          Jump to a section of {t.name}
        </SheetDescription>

        <div className="mt-4 flex flex-col">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => {
                setPropertyMenuOpen(false);
                setTimeout(() => scrollToId(section.id), 120);
              }}
              className="flex items-center justify-between border-b border-slate-100 py-3.5 text-left text-sm font-semibold text-slate-700"
            >
              {section.label}
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </button>
          ))}
        </div>

        {menuProducts.length > 0 && (
          <Button
            type="button"
            className="mt-5 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={() => {
              setPropertyMenuOpen(false);
              setMenuSheetOpen(true);
            }}
            style={{
              backgroundColor: t.primaryColor || "#1e293b",
              color: "#fff",
            }}
          >
            <UtensilsCrossed className="h-4 w-4" />
            View food menu
          </Button>
        )}
      </SheetContent>
    </Sheet>
  );
}
