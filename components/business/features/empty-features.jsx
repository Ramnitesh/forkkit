"use client";

import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function EmptyFeatures({ featureTab, setSearchQuery, setActiveCategory, setFeatureTab }) {
  return (
    <Card className="flex flex-col items-center px-6 py-12 text-center shadow-sm">
      <Search className="h-8 w-8 text-muted-foreground" />
      <h3 className="mt-3 font-bold">
        {featureTab === "manage"
          ? "No purchased features yet"
          : featureTab === "awaiting"
            ? "No features awaiting confirmation"
            : "No matching features"}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        {featureTab === "manage"
          ? "Features you add will appear here, where you can manage and renew them."
          : featureTab === "awaiting"
            ? "Features from your pending payment requests will appear here."
            : "Try a different search, or view all features to explore the complete marketplace."}
      </p>
      <Button
        className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        variant="outline"
        onClick={() => {
          setSearchQuery("");
          setActiveCategory("all");
          setFeatureTab("discover");
        }}
      >
        {featureTab !== "discover"
          ? "Browse features"
          : "View all features"}
      </Button>
    </Card>
  );
}
