"use client";

import { Compass, Clock3, Settings2 } from "lucide-react";
import { isDiscoverableFeature } from "./feature-utils";

export function FeatureTabs({
  featureTab,
  setFeatureTab,
  features,
  pendingFeatures,
  openAwaitingFeatures,
  purchasedFeatures,
}) {
  return (
    <div
      role="tablist"
      aria-label="Feature views"
      className="flex w-full max-w-full gap-1 overflow-x-auto rounded-xl border bg-muted/40 p-1 sm:inline-flex sm:w-auto"
    >
      <button
        type="button"
        role="tab"
        aria-selected={featureTab === "discover"}
        onClick={() => {
          setFeatureTab("discover");
        }}
        className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition sm:text-sm ${
          featureTab === "discover"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Compass className="h-4 w-4" />
        Discover Features
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold">
          {
            features.filter(isDiscoverableFeature).length
          }
        </span>
      </button>
      {pendingFeatures.length > 0 && (
        <button
          type="button"
          role="tab"
          aria-selected={featureTab === "awaiting"}
          onClick={openAwaitingFeatures}
          className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition sm:text-sm ${
            featureTab === "awaiting"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Clock3 className="h-4 w-4" />
          Awaiting confirmation
          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
            {pendingFeatures.length}
          </span>
        </button>
      )}
      <button
        type="button"
        role="tab"
        aria-selected={featureTab === "manage"}
        onClick={() => {
          setFeatureTab("manage");
        }}
        className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition sm:text-sm ${
          featureTab === "manage"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Settings2 className="h-4 w-4" />
        Manage My Features
        {purchasedFeatures.length > 0 && (
          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
            {purchasedFeatures.length}
          </span>
        )}
      </button>
    </div>
  );
}
