"use client";

import { Search } from "lucide-react";
import SearchInput from "@/components/common/search-input";

export function AwaitingToolbar({ searchQuery, setSearchQuery }) {
  return (
    <section className="flex">
      <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Find an awaiting feature" label="Search awaiting features" className="w-full sm:w-64 sm:flex-none" />
    </section>
  );
}
