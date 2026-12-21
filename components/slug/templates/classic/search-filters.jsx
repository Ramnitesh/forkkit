"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Check, SlidersHorizontal, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DietSymbol } from "@/components/slug/common/diet-symbol";

/*
 * One sticky bar: search box, type filter and (on small screens) the category
 * scroller. It sticks directly under the storefront header, whose height is
 * measured because the header can grow with a long hours line.
 */
export default function SearchFilters({
  q,
  setQ,
  setActiveCat,
  activeTypes,
  onToggleType,
  onClearTypes,
  filterConfig,
  typeMode,
  isAccommodation,
  isSalon,
  primaryColor,
  readablePrimary,
  catalogCategories,
  categoryCounts,
  selectedCats,
  onToggleCat,
  onClearCats,
}) {
  const [headerHeight, setHeaderHeight] = useState(56);

  /*
   * Inside a modal (the hotel food menu sheet) the popup has to render within
   * that dialog: a modal dialog blocks clicks on anything portaled outside it.
   */
  const barRef = useRef(null);
  const [popupContainer, setPopupContainer] = useState(null);

  useEffect(() => {
    setPopupContainer(barRef.current?.closest('[role="dialog"]') || null);
  }, []);

  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return undefined;

    const measure = () => setHeaderHeight(header.offsetHeight);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(header);

    return () => observer.disconnect();
  }, []);

  /* Any number of options, behind one filter button. "All" clears it. */
  const filterOptions = filterConfig
    ? [
        { value: "all", label: "All" },
        ...[filterConfig.first, filterConfig.second].filter(Boolean),
      ]
    : [];
  const activeLabels = filterOptions
    .filter((option) => activeTypes.includes(option.value))
    .map((option) => option.label);
  const typeLabel = typeMode === "diet" ? "Preference" : "Service";

  const showTypes = filterOptions.length > 1;
  const activeCount = activeTypes.length + selectedCats.length;

  const sectionTitle =
    "px-2 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400";
  const row = (selected) =>
    `flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-semibold hover:bg-slate-50 ${
      selected ? "text-slate-900" : "text-slate-600"
    }`;

  const checkbox = (selected) => (
    <span
      className="grid h-4 w-4 shrink-0 place-items-center rounded border border-slate-300"
      style={
        selected
          ? {
              backgroundColor: primaryColor,
              borderColor: primaryColor,
              color: readablePrimary,
            }
          : undefined
      }
    >
      {selected && <Check className="h-3 w-3" />}
    </span>
  );

  const totalCount = Object.values(categoryCounts).reduce((a, b) => a + b, 0);
  const categories = catalogCategories.map((category) => ({
    id: category.id,
    label: `${category.icon || ""} ${category.name}`.trim(),
    count: categoryCounts[category.id] || 0,
  }));

  return (
    <div
      ref={barRef}
      className="sticky z-30 border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur"
      style={{ top: headerHeight }}
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:px-4">
        {/* The one search field */}
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActiveCat("all");
            }}
            placeholder={
              isAccommodation
                ? "Search rooms, services and products..."
                : "Search products and services..."
            }
            className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9 pr-16 text-sm text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-slate-200"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-200"
            >
              Clear
            </button>
          )}
        </div>

        {/* Every filter lives behind this one button */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Filters"
              className={`relative h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 ${
                "inline-flex"}`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden lg:inline">Filter</span>
              {activeCount > 0 && (
                <span
                  className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none"
                  style={{ backgroundColor: primaryColor, color: readablePrimary }}
                >
                  {activeCount}
                </span>
              )}
            </button>
          </PopoverTrigger>

          <PopoverContent
            align="end"
            container={popupContainer}
            className="max-h-[70vh] w-64 overflow-y-auto rounded-xl p-2"
          >
            {showTypes && (
              <div>
                <p className={sectionTitle}>{typeLabel}</p>
                {filterOptions.map((option) => {
                  const isAll = option.value === "all";
                  const selected = isAll
                    ? activeCount === 0
                    : activeTypes.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        isAll ? onClearTypes() : onToggleType(option.value)
                      }
                      aria-pressed={selected}
                      className={row(selected)}
                    >
                      {typeMode === "diet" && !isAll && (
                        <DietSymbol diet={option.value} title={option.label} />
                      )}
                      <span className="flex-1">{option.label}</span>
                      {checkbox(selected)}
                    </button>
                  );
                })}
              </div>
            )}

            {categories.length > 0 && (
              <div className={showTypes ? "mt-2 border-t border-slate-100 pt-2" : ""}>
                <p className={sectionTitle}>Categories</p>
                <button
                  type="button"
                  onClick={onClearCats}
                  aria-pressed={selectedCats.length === 0}
                  className={row(selectedCats.length === 0)}
                >
                  <span className="flex-1">All categories</span>
                  <span className="text-xs text-slate-400">{totalCount}</span>
                  {checkbox(selectedCats.length === 0)}
                </button>
                {categories.map(({ id, label, count }) => {
                  const selected = selectedCats.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onToggleCat(id)}
                      aria-pressed={selected}
                      className={row(selected)}
                    >
                      <span className="flex-1">{label}</span>
                      <span className="text-xs text-slate-400">{count}</span>
                      {checkbox(selected)}
                    </button>
                  );
                })}
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
