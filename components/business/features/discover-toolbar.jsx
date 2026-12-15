"use client";

import { Search } from "lucide-react";
import { FEATURE_CATEGORIES } from "./catalog";
import { isDiscoverableFeature } from "./feature-utils";
import SearchInput from "@/components/common/search-input";
import MultiSelectDropdown from "@/components/common/multi-select-dropdown";

export function DiscoverToolbar({
  searchQuery,
  setSearchQuery,
  features,
  activeCategory,
  setActiveCategory,
}) {
  const countFor = (category) =>
    features.filter(
      (feature) =>
        isDiscoverableFeature(feature) &&
        (!category.featureKeys || category.featureKeys.includes(feature.key)),
    ).length;

  return (
    <section aria-label="Find a feature" className="flex items-center gap-2">
      <SearchInput
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder="What would you like to improve?"
        label="Search features"
        className="w-full sm:w-64 sm:flex-none"
      />
      <MultiSelectDropdown
        label="Categories"
        allLabel="All features"
        selected={activeCategory}
        onChange={setActiveCategory}
        options={FEATURE_CATEGORIES.filter((category) => category.featureKeys).map((category) => ({
          id: category.key,
          name: category.label,
          count: countFor(category),
        }))}
      />
    </section>
  );
}
