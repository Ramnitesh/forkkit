"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { X } from "lucide-react";
import { useCart } from "@/lib/storefront/cart-store";
import { getTenantUrl } from "@/lib/business/navigation";
import { formatInr } from "../shared/ui";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { getReadableColor } from "@/lib/utils";
import SearchFilters from "../../classic/search-filters";
import MenuCard from "./menu-card";

/* The full-screen food menu. */
export default function HotelFoodMenuSheet({
  open,
  onOpenChange,
  slug,
  tenant,
  categories,
  products,
  onAdd,
  onOpen,
  counts,
  onIncrement,
  onDecrement,
}) {
  const { items } = useCart();

  const [q, setQ] = useState("");

  /*
   * The classic template's one search bar: the type filter (veg / non-veg...)
   * and the categories are multi-select behind its Filter button, and nothing
   * chosen shows everything.
   */
  const [activeTypes, setActiveTypes] = useState([]);
  const [selectedCats, setSelectedCats] = useState([]);

  const toggle = (setter) => (value) =>
    setter((current) =>
      current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value],
    );

  const productLabel = resolveProductLabel(tenant);
  const typeMode = productLabel.enabled ? productLabel.kind : null;
  const filterConfig = typeMode
    ? {
        first: { value: productLabel.values[0], label: productLabel.labels[0] },
        second: {
          value: productLabel.values[1],
          label: productLabel.labels[1],
        },
      }
    : null;

  const primaryColor = tenant.primaryColor || "#1e293b";
  const readablePrimary = getReadableColor(primaryColor);

  const { filtered, categoryCounts } = useMemo(() => {
    const term = q.trim().toLowerCase();
    const counts = Object.fromEntries(categories.map((c) => [c.id, 0]));
    const list = [];

    for (const p of products) {
      if (
        term &&
        !`${p.name || ""} ${p.description || ""}`.toLowerCase().includes(term)
      ) {
        continue;
      }

      if (typeMode && activeTypes.length) {
        const type = normalizeProductValue(p.diet, typeMode);

        if (
          !(typeMode === "gender" && type === "unisex") &&
          !activeTypes.includes(type)
        ) {
          continue;
        }
      }

      /* Counts in the filter ignore the category selection itself. */
      if (p.categoryId in counts) counts[p.categoryId] += 1;

      if (selectedCats.length && !selectedCats.includes(p.categoryId)) {
        continue;
      }

      list.push(p);
    }

    return { filtered: list, categoryCounts: counts };
  }, [products, categories, q, typeMode, activeTypes, selectedCats]);

  const cartCount = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);

  const cartTotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        className="flex h-[100dvh] max-h-[100dvh] flex-col gap-0 p-0"
      >
        <div
          className="flex items-center justify-between px-4 py-3 text-white"
          style={{ backgroundColor: tenant.primaryColor || "#1e293b" }}
        >
          <div>
            <SheetTitle className="text-sm font-black text-white">
              {tenant.name}
            </SheetTitle>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">
              Food menu
            </p>
          </div>

          <SheetClose asChild>
            <button
              type="button"
              aria-label="Close food menu"
              className="grid h-9 w-9 place-items-center rounded-full /15 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              <X className="h-4 w-4" />
            </button>
          </SheetClose>
        </div>

        <SheetDescription className="sr-only">
          Browse and add dishes from {tenant.name}
        </SheetDescription>

        <SearchFilters
          q={q}
          setQ={setQ}
          setActiveCat={() => {}}
          activeTypes={activeTypes}
          onToggleType={toggle(setActiveTypes)}
          onClearTypes={() => setActiveTypes([])}
          filterConfig={filterConfig}
          typeMode={typeMode}
          primaryColor={primaryColor}
          readablePrimary={readablePrimary}
          catalogCategories={categories}
          categoryCounts={categoryCounts}
          selectedCats={selectedCats}
          onToggleCat={toggle(setSelectedCats)}
          onClearCats={() => setSelectedCats([])}
        />

        <div className="flex-1 overflow-y-auto bg-stone-50 px-4 py-4">
          {filtered.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-500">
              No dishes match your search.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filtered.map((p) => (
                <MenuCard
                  key={p.id}
                  product={p}
                  tenant={tenant}
                  qty={counts?.[p.id] || 0}
                  onAdd={onAdd}
                  onIncrement={onIncrement}
                  onDecrement={(product) => onDecrement(product.id)}
                  onOpen={onOpen}
                />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <Button
            asChild
            className="h-11 w-full text-sm font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <a href={getTenantUrl(slug, "/cart")}>
              {cartCount > 0
                ? `View cart · ${cartCount} item${
                    cartCount === 1 ? "" : "s"
                  } · ${formatInr(cartTotal)}`
                : "View cart"}
            </a>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
