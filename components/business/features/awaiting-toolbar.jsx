"use client";

import { Search } from "lucide-react";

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
      <label className="relative block w-full sm:w-64">
        <span className="sr-only">Search awaiting features</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Find an awaiting feature"
          className="h-10 w-full rounded-xl border bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
        />
      </label>
    </section>
  );
}
