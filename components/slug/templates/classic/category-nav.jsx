"use client";

import { DietSymbol } from "@/components/slug/common/diet-symbol";

/* Category and type navigation shown on large screens. */
export default function CategoryNav({
  activeCat,
  scrollToCat,
  dietFilter,
  setDietFilter,
  filterConfig,
  typeMode,
  primaryColor,
  readablePrimary,
  catalogCategories,
  filtered,
  visibleProductCount,
  visibleItemCount,
}) {
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-6 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
        <div className="px-3 pb-3 pt-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-slate-400">
            Browse
          </p>
          <h2 className="mt-1 text-base font-extrabold text-slate-900">
            Our collection
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {visibleItemCount} items available
          </p>
        </div>
        <button
          type="button"
          onClick={() => scrollToCat("all")}
          aria-pressed={activeCat === "all"}
          className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-xs font-bold transition ${
            activeCat === "all"
              ? "shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
          style={
            activeCat === "all"
              ? { backgroundColor: primaryColor, color: readablePrimary }
              : undefined
          }
        >
          <span className="flex items-center gap-2">
            <span>✦</span> All items
          </span>
          <span>{visibleProductCount}</span>
        </button>
        {catalogCategories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => scrollToCat(category.id)}
            aria-pressed={activeCat === category.id}
            className={`mb-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-3 text-left text-xs font-semibold transition ${
              activeCat === category.id
                ? "shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
            style={
              activeCat === category.id
                ? { backgroundColor: primaryColor, color: readablePrimary }
                : undefined
            }
          >
            <span className="flex min-w-0 items-center gap-2">
              <span>{category.icon}</span>
              <span className="truncate">{category.name}</span>
            </span>
            <span className="shrink-0 opacity-70">
              {filtered[category.id]?.length || 0}
            </span>
          </button>
        ))}
        {filterConfig && (
          <div className="mt-3 border-t border-slate-100 px-2 pt-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">
              {typeMode === "diet" ? "Preference" : "Service type"}
            </p>
            <button
              type="button"
              onClick={() => setDietFilter("all")}
              className={`mb-1 w-full rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${dietFilter === "all" ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}
            >
              All
            </button>
            {[filterConfig.first, filterConfig.second].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDietFilter(option.value)}
                className={`mb-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${dietFilter === option.value ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}
              >
                {typeMode === "diet" && (
                  <DietSymbol diet={option.value} title={option.label} />
                )}
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
