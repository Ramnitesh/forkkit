"use client";

import { Clock3, Compass, Settings2 } from "lucide-react";
import StatCard from "@/components/common/stat-card";
import { isDiscoverableFeature } from "./feature-utils";

/* How many features are on, waiting for confirmation, and still available. */
export function FeatureStats({ features, purchasedFeatures, pendingFeatures }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      <StatCard icon={Settings2} label="Active features" value={purchasedFeatures.length} />
      <StatCard icon={Clock3} label="Awaiting confirmation" value={pendingFeatures.length} />
      <StatCard icon={Compass} label="Available to add" value={features.filter(isDiscoverableFeature).length} />
    </div>
  );
}
