"use client";

import { Search } from "lucide-react";
import SearchInput from "@/components/common/search-input";

export function AwaitingToolbar({ searchQuery, setSearchQuery }) {
  return (
    <section className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-base font-bold sm:text-lg">
          Features awaiting confirmation
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Track features from all your pending payment requests.
        </p>
      </div>
      <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Find an awaiting feature" label="Search awaiting features" className="w-full sm:w-64 sm:flex-none" />
    </section>
  );
}
