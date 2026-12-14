"use client";

import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Search } from "lucide-react";
import { DietSymbol } from "@/components/slug/common/diet-symbol";

/* Search box, type filter and the category scroller shown on small screens. */
export default function SearchFilters({
  q,
  setQ,
  activeCat,
  setActiveCat,
  dietFilter,
  setDietFilter,
  filterConfig,
  typeMode,
  isAccommodation,
  isSalon,
  primaryColor,
  readablePrimary,
  catalogCategories,
  filtered,
  visibleItemCount,
  scrollToCat,
}) {
  return (
    <div className="relative z-20 mx-auto -mt-5 max-w-[1500px] px-3 sm:-mt-7 sm:px-6 lg:px-10">
      <Card className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_18px_55px_-28px_rgba(15,23,42,0.45)] sm:rounded-3xl sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 transition focus-within:border-slate-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-slate-100 sm:rounded-2xl">
            <Search className="h-5 w-5 shrink-0 text-slate-400" />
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
              className="h-12 border-0 bg-transparent text-sm text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:ring-0 sm:h-14 sm:text-base"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-200"
              >
                Clear
              </button>
            )}
          </div>

          {filterConfig && (
            <div className="flex flex-col gap-2 lg:min-w-[280px]">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                {typeMode === "diet" ? "Choose preference" : "Choose service"}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDietFilter("all")}
                  aria-pressed={dietFilter === "all"}
                  className={`rounded-full border px-4 py-2.5 text-xs font-bold transition ${
                    dietFilter === "all"
                      ? "border-transparent shadow-sm"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                  style={
                    dietFilter === "all"
                      ? {
                          backgroundColor: primaryColor,
                          color: readablePrimary,
                        }
                      : undefined
                  }
                >
                  All
                </button>
                {[filterConfig.first, filterConfig.second].map((option) => {
                  const selected = dietFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setDietFilter(option.value)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2.5 text-xs font-bold transition ${
                        selected
                          ? "border-transparent shadow-sm"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                      style={
                        selected
                          ? {
                              backgroundColor: primaryColor,
                              color: readablePrimary,
                            }
                          : undefined
                      }
                    >
                      {typeMode === "diet" && (
                        <DietSymbol
                          diet={option.value}
                          title={option.label}
                        />
                      )}
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Mobile category scroller */}
        <div className="mt-4 border-t border-slate-100 pt-4 lg:hidden">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Explore categories
            </span>
            <span className="text-[11px] text-slate-400">
              {visibleItemCount} items
            </span>
          </div>
          <div className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            <button
              type="button"
              onClick={() => scrollToCat("all")}
              aria-pressed={activeCat === "all"}
              className={`shrink-0 snap-start rounded-full px-4 py-2.5 text-xs font-bold transition ${
                activeCat === "all"
                  ? "shadow-sm"
                  : "bg-slate-100 text-slate-600"
              }`}
              style={
                activeCat === "all"
                  ? { backgroundColor: primaryColor, color: readablePrimary }
                  : undefined
              }
            >
              {isAccommodation ? "🛏️" : isSalon ? "✂️" : "✦"} All items
            </button>
            {catalogCategories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCat(category.id)}
                aria-pressed={activeCat === category.id}
                className={`shrink-0 snap-start rounded-full px-4 py-2.5 text-xs font-bold transition ${
                  activeCat === category.id
                    ? "shadow-sm"
                    : "bg-slate-100 text-slate-600"
                }`}
                style={
                  activeCat === category.id
                    ? {
                        backgroundColor: primaryColor,
                        color: readablePrimary,
                      }
                    : undefined
                }
              >
                {category.icon} {category.name}
                <span className="ml-1 opacity-70">
                  {filtered[category.id]?.length || 0}
                </span>
              </button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
