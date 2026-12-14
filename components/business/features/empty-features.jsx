"use client";

import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import EmptyState from "@/components/common/empty-state";

export function EmptyFeatures({ featureTab, setSearchQuery, setActiveCategory, setFeatureTab }) {
  const [title, description] =
    featureTab === "manage"
      ? ["No purchased features yet", "Features you add will appear here, where you can manage and renew them."]
      : featureTab === "awaiting"
        ? ["No features awaiting confirmation", "Features from your pending payment requests will appear here."]
        : ["No matching features", "Try a different search, or view all features to explore the complete marketplace."];

  return (
    <EmptyState
      icon={Search}
      title={title}
      description={description}
      action={
        <Button
          variant="secondary"
          onClick={() => {
            setSearchQuery("");
            setActiveCategory("all");
            setFeatureTab("discover");
          }}
        >
          {featureTab !== "discover" ? "Browse features" : "View all features"}
        </Button>
      }
    />
  );
}
