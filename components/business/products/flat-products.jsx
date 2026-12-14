"use client";

import { AnimatePresence } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProductRow } from "./product-row";

export function FlatProducts({
  filtered,
  labels,
  openNewInCat,
  selectedCategories,
  pagedItems,
  cats,
  openEdit,
  openCopy,
  del,
  salonMode,
  hasProductBarcode,
  stockMode,
  adjustStock,
  openLabelCustomizer,
  adjustingId,
  totalPages,
  safePage,
  PAGE_SIZE,
  setPage,
}) {
  return (
    <div className="grid gap-3">
      {filtered.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground border-dashed">
          {labels.noItems}.{" "}
          <button
            onClick={() => openNewInCat(selectedCategories[0])}
            className="underline"
          >
            {labels.addOne}
          </button>
        </Card>
      ) : (
        <>
          <AnimatePresence>
            {pagedItems.map((p) => (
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

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2">
              <p className="text-xs text-muted-foreground">
                Showing {(safePage - 1) * PAGE_SIZE + 1}-
                {Math.min(safePage * PAGE_SIZE, filtered.length)} of{" "}
                {filtered.length}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-8"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                >
                  Prev
                </Button>
                <span className="text-xs font-medium text-foreground">
                  {safePage} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-8"
                  onClick={() =>
                    setPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={safePage >= totalPages}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
