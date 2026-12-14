"use client";

import { X, Search, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { skuFor } from "./product-codes";

export function BulkStockDialog({
  bulkStockOpen,
  setBulkStockOpen,
  setBulkPickerOpen,
  setBulkPickerQuery,
  bulkProducts,
  cats,
  bulkDraft,
  setBulkDraft,
  removeBulkProduct,
  bulkProductIds,
  items,
  bulkPickerOpen,
  bulkPickerQuery,
  bulkPickerProducts,
  addBulkProduct,
  applyBulkStock,
}) {
  return (
    <Dialog
      open={bulkStockOpen}
      onOpenChange={(value) => {
        setBulkStockOpen(value);

        if (!value) {
          setBulkPickerOpen(false);
          setBulkPickerQuery("");
        }
      }}
    >
      <DialogContent className="w-[calc(100vw-1rem)] max-w-lg sm:w-full">
        <DialogHeader>
          <DialogTitle>Bulk Stock Update</DialogTitle>
          <p className="text-xs text-muted-foreground">
            {bulkProducts.length} product
            {bulkProducts.length !== 1 ? "s" : ""} selected. Add more products
            below, then set their new stock quantities.
          </p>
        </DialogHeader>

        <div className="max-h-[46vh] space-y-2 overflow-y-auto">
          {bulkProducts.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
              No products selected. Use “Add more products” below to choose
              products.
            </p>
          ) : (
            bulkProducts.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-2 rounded-lg border p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {skuFor(p, cats)}
                  </p>
                </div>

                <Input
                  type="number"
                  min="0"
                  aria-label={`Stock quantity for ${p.name}`}
                  className="w-20 text-center sm:w-24"
                  value={bulkDraft[p.id] ?? String(p.stockQty ?? 0)}
                  onChange={(e) =>
                    setBulkDraft((draft) => ({
                      ...draft,
                      [p.id]: e.target.value,
                    }))
                  }
                />

                <button
                  type="button"
                  aria-label={`Remove ${p.name} from bulk update`}
                  className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => removeBulkProduct(p.id)}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {bulkProductIds.length < items.length ? (
          bulkPickerOpen ? (
            <div className="rounded-lg border p-2">
              <div className="relative mb-2">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  autoFocus
                  value={bulkPickerQuery}
                  onChange={(e) => setBulkPickerQuery(e.target.value)}
                  placeholder="Search products by name or SKU"
                  className="h-9 pl-8"
                />
              </div>

              <div className="max-h-40 space-y-1 overflow-y-auto">
                {bulkPickerProducts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No products found.
                  </p>
                ) : (
                  bulkPickerProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addBulkProduct(p)}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
                    >
                      <span className="min-w-0 truncate text-xs font-medium">
                        {p.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {skuFor(p, cats)}
                      </span>
                    </button>
                  ))
                )}
              </div>

              <Button
                type="button"
                variant="secondary"
                className="mt-2 w-full"
                onClick={() => {
                  setBulkPickerOpen(false);
                  setBulkPickerQuery("");
                }}
              >
                Done adding
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              className="mt-2 w-full"
              onClick={() => setBulkPickerOpen(true)}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add more products ({items.length - bulkProductIds.length}{" "}
              available)
            </Button>
          )
        ) : (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            All products have been added.
          </p>
        )}

        <div className="mt-5 flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => setBulkStockOpen(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            className="flex-1"
            onClick={applyBulkStock}
          >
            Apply Changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
