"use client";

import { Button } from "@/components/ui/button";
import { UtensilsCrossed } from "lucide-react";
import { ProductCard, SectionHeading } from "../shared/ui";
import { LabelChips, filterByProductLabel } from "@/components/slug/common/product-label";

/* A first few dishes, with the way into the full menu. */
export default function DiningSection({
  t,
  menuProducts,
  dietFilter,
  setDietFilter,
  counts,
  openMenu,
  addMenu,
  bumpMenu,
  decrement,
  setMenuSheetOpen,
}) {
  return (
    menuProducts.length > 0 && (
      <section
        id="dining"
        className="scroll-mt-40 border-y border-slate-200 bg-white py-12"
      >
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <SectionHeading
            eyebrow="Dining"
            title="Food menu"
            action="View full menu"
            onAction={() => setMenuSheetOpen(true)}
          />

          <LabelChips
            t={t}
            value={dietFilter}
            onChange={setDietFilter}
            className="mb-4"
          />

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {filterByProductLabel(t, menuProducts, dietFilter)
              .slice(0, 8)
              .map((p) => (
                <ProductCard
                  key={p.id}
                  p={p}
                  t={t}
                  cta="View"
                  onOpen={openMenu}
                  onAdd={addMenu}
                  emoji="🍽️"
                  qty={counts[p.id] || 0}
                  onIncrement={bumpMenu}
                  onDecrement={(product) => decrement(product.id)}
                />
              ))}
          </div>

          <div className="mt-8 text-center">
            <Button
              type="button"
              size="lg"
              onClick={() => setMenuSheetOpen(true)}
              style={{
                backgroundColor: t.primaryColor || "#1e293b",
                color: "#fff",
              }}
            >
              <UtensilsCrossed className="h-5 w-5" />
              View full food menu
            </Button>
          </div>
        </div>
      </section>
    )
  );
}
