"use client";

import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function NoMatchingCategories({ setSearch, setSelectedCategoryIds }) {
  return (
    <Card className="p-10 text-center">
      <Search className="mx-auto h-12 w-12 text-muted-foreground/40" />

      <div className="mt-3 font-medium">No matching categories</div>

      <p className="mt-1 text-sm text-muted-foreground">
        Try a different search or clear the category filter.
      </p>

      <Button
        variant="secondary"
        size="sm"
        className="mt-4"
        onClick={() => {
          setSearch("");
          setSelectedCategoryIds([]);
        }}
      >
        Clear filters
      </Button>
    </Card>
  );
}
