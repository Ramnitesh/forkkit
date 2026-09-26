"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Package, Plus } from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * Searchable catalog picker.
 *
 * Opens a dialog with a search box listing the tenant's products/services
 * grouped by category. Selecting one calls `onSelect(product)` so the
 * caller can add it to an order — the default amount is auto-filled by the
 * caller from `product.discountPrice ?? product.price`.
 */
export default function ServiceProductPicker({
  open,
  onOpenChange,
  products = [],
  categories = [],
  onSelect,
  title = "Add item",
  emptyText = "No items found.",
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) {
      setQuery("");
    }
  }, [open]);

  const categoryName = useMemo(() => {
    const map = {};

    (categories || []).forEach((category) => {
      map[category.id] = category.name;
    });

    return map;
  }, [categories]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();

    const filtered = (products || []).filter((product) => {
      if (!q) return true;

      return String(product.name || "")
        .toLowerCase()
        .includes(q);
    });

    const byCategory = {};

    filtered.forEach((product) => {
      const key = categoryName[product.categoryId] || "Other";

      if (!byCategory[key]) {
        byCategory[key] = [];
      }

      byCategory[key].push(product);
    });

    return byCategory;
  }, [products, query, categoryName]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search services / products..."
            className="pl-9"
          />
        </div>

        <div className="max-h-[50vh] space-y-4 overflow-y-auto pr-1">
          {Object.keys(grouped).length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
              <Package className="h-8 w-8 text-muted-foreground/50" />

              <p className="text-sm">{emptyText}</p>
            </div>
          ) : (
            Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {category}
                </div>

                <div className="space-y-1.5">
                  {items.map((product) => {
                    const price =
                      product.discountPrice != null
                        ? Number(product.discountPrice)
                        : Number(product.price);

                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => {
                          onSelect?.(product);
                          onOpenChange(false);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition hover:border-primary/50 hover:bg-muted/50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">{product.name}</div>

                          <div className="text-xs text-muted-foreground">
                            {inr(price)}
                            {product.discountPrice != null && (
                              <span className="line-through opacity-70">
                                {" "}
                                {inr(product.price)}
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          aria-hidden="true"
                          className="pointer-events-none inline-flex h-9 w-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0"
                        >
                          <Plus className="h-4 w-4" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}