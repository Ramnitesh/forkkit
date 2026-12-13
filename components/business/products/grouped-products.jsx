"use client";

import { Plus } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProductRow } from "./product-row";

export function GroupedProducts({
  cats,
  filtered,
  q,
  salonMode,
  stockFilter,
  expandedCats,
  openNewInCat,
  t,
  loading,
  labels,
  openEdit,
  openCopy,
  del,
  hasProductBarcode,
  stockMode,
  adjustStock,
  openLabelCustomizer,
  adjustingId,
  setExpandedCats,
}) {
  return (
    <div className="space-y-6">
      {cats.map((c) => {
        const catProducts = filtered.filter(
          (p) => p.categoryId === c.id,
        );

        if (
          catProducts.length === 0 &&
          (q || (!salonMode && stockFilter !== "all"))
        ) {
          return null;
        }

        const expanded = Boolean(expandedCats[c.id]);
        const shownCatProducts = expanded
          ? catProducts
          : catProducts.slice(0, 10);

        return (
          <section key={c.id} className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="flex items-center gap-2 text-base font-bold md:text-lg">
                <span className="text-xl">{c.icon}</span>
                {c.name}
                <span className="text-xs font-normal text-muted-foreground">
                  ({catProducts.length} item
                  {catProducts.length !== 1 ? "s" : ""})
                </span>
              </h2>

              <Button
                size="sm"
                variant="outline"
                onClick={() => openNewInCat(c.id)}
                disabled={!t || loading}
                className="h-8"
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Add
              </Button>
            </div>

            {catProducts.length === 0 ? (
              <Card className="p-6 text-center text-sm text-muted-foreground border-dashed">
                {labels.noItemsInCategory}{" "}
                <button
                  onClick={() => openNewInCat(c.id)}
                  className="underline"
                >
                  {labels.addOne}
                </button>
              </Card>
            ) : (
              <div className="grid gap-3">
                <AnimatePresence>
                  {shownCatProducts.map((p) => (
                    <ProductRow
                      key={p.id}
                      p={p}
                      cats={cats}
                      onEdit={openEdit}
                      onCopy={openCopy}
                      onDelete={del}
                      salonMode={salonMode}
                      hasProductBarcode={hasProductBarcode}
                      stockMode={stockMode}
                      onAdjustStock={adjustStock}
                      onPrint={openLabelCustomizer}
                      adjusting={adjustingId === p.id}
                    />
                  ))}
                </AnimatePresence>
                {catProducts.length > 10 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-8 w-fit"
                    onClick={() =>
                      setExpandedCats((prev) => ({
                        ...prev,
                        [c.id]: !prev[c.id],
                      }))
                    }
                  >
                    {expanded
                      ? "Show less"
                      : `Show more (${catProducts.length - shownCatProducts.length} more)`}
                  </Button>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
