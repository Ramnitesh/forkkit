"use client";

import { Search, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/common/search-input";

export function ManageToolbar({ searchQuery, setSearchQuery, openBillingHistory }) {
  return (
    <section className="flex items-center justify-between gap-2">
      <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Find a feature you have" label="Search your features" className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0"
          onClick={openBillingHistory}
        >
          <ReceiptText className="mr-2 h-4 w-4" />
          Billing history
        </Button>
    </section>
  );
}
