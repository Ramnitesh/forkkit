"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Search, X } from "lucide-react";
import { useCart } from "@/lib/storefront/cart-store";
import { getTenantUrl } from "@/lib/business/navigation";
import { formatInr } from "../shared/ui";
import { LabelChips, filterByProductLabel } from "@/components/slug/common/product-label";
import MenuChip from "./menu-chip";
import MenuCard from "./menu-card";

/* The full-screen food menu. */
export default function HotelFoodMenuSheet({
  open,
  onOpenChange,
  slug,
  tenant,
  categories,
  products,
  labelFilter,
  onLabelFilterChange,
  onAdd,
  onOpen,
  counts,
  onIncrement,
  onDecrement,
}) {
  const { items } = useCart();

  const [q, setQ] = useState("");
  const [activeCat, setActiveCat] = useState("all");

  const filtered = useMemo(() => {
    let list = filterByProductLabel(tenant, products, labelFilter);

    if (activeCat !== "all") {
      list = list.filter((p) => p.categoryId === activeCat);
    }

    const term = q.trim().toLowerCase();

    if (term) {
      list = list.filter((p) =>
        `${p.name || ""} ${p.description || ""}`.toLowerCase().includes(term),
      );
    }

    return list;
  }, [products, activeCat, q, labelFilter, tenant]);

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

        <div className="border-b border-slate-200 bg-white px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search food items..."
              className="h-10 rounded-full pl-9"
            />
          </div>

          <LabelChips
            t={tenant}
            value={labelFilter}
            onChange={onLabelFilterChange}
            className="mt-3"
          />

          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <MenuChip
              active={activeCat === "all"}
              onClick={() => setActiveCat("all")}
            >
              All
            </MenuChip>

            {categories.map((category) => (
              <MenuChip
                key={category.id}
                active={activeCat === category.id}
                onClick={() => setActiveCat(category.id)}
              >
                {category.name}
              </MenuChip>
            ))}
          </div>
        </div>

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
