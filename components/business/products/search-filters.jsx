"use client";

import { Search, ScanLine, ListFilter, ChevronDown, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";

export function SearchFilters({
  q,
  setQ,
  salonMode,
  labels,
  hasProductBarcode,
  scanMatch,
  openEdit,
  setScanInput,
  setScannerOpen,
  categoryMenuRef,
  setCategoryOpen,
  categoryOpen,
  selectedCategories,
  categoryQuery,
  setCategoryQuery,
  setSelectedCategories,
  visibleCategories,
  toggleCategory,
  countFor,
  productCountLabel,
  cats,
}) {
  return (
    <div className="mb-4 space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-400" />
          <Input
            value={q}
            maxLength={80}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              salonMode
                ? labels.search
                : hasProductBarcode
                  ? "Search name, SKU, barcode..."
                  : "Search by name or SKU..."
            }
            className={`h-11 pl-10 ${!salonMode && hasProductBarcode ? "pr-20 sm:pr-24" : "pr-16 sm:pr-20"}`}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !salonMode && hasProductBarcode) {
                const match = scanMatch;
                if (match) {
                  e.preventDefault();
                  openEdit(match);
                  setQ("");
                }
              }
            }}
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="rounded px-1.5 py-0.5 text-[11px] text-neutral-400 hover:text-neutral-600"
              >
                Clear
              </button>
            )}
            <span className="hidden rounded border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 sm:inline-flex">
              ⌘K
            </span>
            {!salonMode && hasProductBarcode && (
              <button
                type="button"
                onClick={() => {
                  setScanInput("");
                  setScannerOpen(true);
                }}
                className="grid h-8 w-8 place-items-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-primary"
                title="Scan barcode"
              >
                <ScanLine className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        </div>

        <div ref={categoryMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setCategoryOpen((open) => !open)}
            className="flex h-8 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-50"
            aria-expanded={categoryOpen}
          >
            <ListFilter className="h-3.5 w-3.5" />
            Categories
            {selectedCategories.length > 0 ? (
              <span className="rounded bg-primary/10 px-1 text-[9px] text-primary">
                {selectedCategories.length}
              </span>
            ) : null}
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {categoryOpen && (
            <div className="absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border border-border bg-card p-1 shadow-lg">
              <div className="relative p-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                <Input
                  autoFocus
                  value={categoryQuery}
                  onChange={(event) => setCategoryQuery(event.target.value)}
                  placeholder="Search categories"
                  className="h-8 pl-7 text-[11px]"
                />
              </div>

              <div className="max-h-44 overflow-y-auto px-0.5 pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategories([])}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-foreground hover:bg-muted"
                >
                  <span>All categories</span>
                  {selectedCategories.length === 0 ? (
                    <Check className="h-3 w-3 text-primary" />
                  ) : null}
                </button>

                {visibleCategories.length ? (
                  visibleCategories.map((category) => {
                    const checked = selectedCategories.includes(category.id);

                    return (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => toggleCategory(category.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] hover:bg-muted"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border"
                            }`}
                          >
                            {checked ? <Check className="h-2 w-2" /> : null}
                          </span>
                          <span className="truncate">
                            {category.icon} {category.name}
                          </span>
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {countFor(category.id)}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="px-2 py-3 text-center text-[10px] text-muted-foreground">
                    No categories found
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-border px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategories([])}
                  className="text-[10px] font-semibold text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryOpen(false)}
                  className="rounded-md bg-primary px-2 py-1 text-[10px] font-bold text-primary-foreground"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Added {productCountLabel} {labels.items.toLowerCase()}
      </p>

      {selectedCategories.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1 pt-1">
          <span className="mr-0.5 text-[10px] font-semibold text-muted-foreground">
            Selected categories
          </span>
          {selectedCategories.map((id) => {
            const category = cats.find((item) => item.id === id);

            return (
              <button
                key={id}
                type="button"
                onClick={() => toggleCategory(id)}
                className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
              >
                <span>{category?.icon}</span>
                {category?.name || "Category"}
                <X className="h-2.5 w-2.5" />
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedCategories([])}
            className="text-[10px] font-semibold text-muted-foreground underline"
          >
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}
