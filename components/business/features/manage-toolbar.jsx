"use client";

import { Search, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/common/search-input";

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
        <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Find a feature you have" label="Search your features" className="w-full sm:w-64 sm:flex-none" />
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0"
          onClick={openBillingHistory}
        >
          <ReceiptText className="mr-2 h-4 w-4" />
          Billing history
        </Button>
      </div>
    </section>
  );
}
