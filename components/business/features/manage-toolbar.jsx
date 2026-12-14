"use client";

import { Search, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ManageToolbar({ searchQuery, setSearchQuery, openBillingHistory }) {
  return (
    <section className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-base font-bold sm:text-lg">
          Manage My Features
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          View your active features, renew access, change settings,
          or switch off features.
        </p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        <label className="relative block w-full sm:w-64">
          <span className="sr-only">Search your features</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Find a feature you have"
            className="h-10 w-full rounded-xl border bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          className="h-10 shrink-0 rounded-xl border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          onClick={openBillingHistory}
        >
          <ReceiptText className="mr-2 h-4 w-4" />
          Billing history
        </Button>
      </div>
    </section>
  );
}
