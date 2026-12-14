"use client";

import { Search } from "lucide-react";
import { FEATURE_CATEGORIES } from "./catalog";
import { isDiscoverableFeature } from "./feature-utils";

export function DiscoverToolbar({
  searchQuery,
  setSearchQuery,
  features,
  activeCategory,
  setActiveCategory,
}) {
  return (
    <section aria-labelledby="feature-finder-title">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h2
            id="feature-finder-title"
            className="text-base font-bold sm:text-lg"
          >
            Browse by goal
          </h2>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">Search features</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) =>
                setSearchQuery(event.target.value)
              }
              placeholder="What would you like to improve?"
              className="h-10 w-full rounded-xl border bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
            />
          </label>
        </div>
      </div>

      <div className="-mx-1 mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0 lg:grid-cols-5">
        {FEATURE_CATEGORIES.map((category) => {
          const count = features.filter(
            (feature) =>
              isDiscoverableFeature(feature) &&
              (!category.featureKeys ||
                category.featureKeys.includes(feature.key)),
          ).length;
          const isActive = activeCategory === category.key;

          return (
            <button
              key={category.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveCategory(category.key)}
              className={`flex shrink-0 snap-start items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition sm:shrink ${isActive ? "border-primary/40 bg-primary/5 shadow-sm ring-1 ring-primary/20" : "bg-card hover:border-primary/20 hover:bg-primary/5/40"}`}
            >
              <span className="whitespace-nowrap text-xs font-bold sm:text-sm">
                {category.label}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
