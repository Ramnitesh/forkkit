"use client";

import { Compass, Clock3, Settings2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import StatusBadge from "@/components/common/status-badge";
import { isDiscoverableFeature } from "./feature-utils";

export function FeatureTabs({
  featureTab,
  setFeatureTab,
  features,
  pendingFeatures,
  openAwaitingFeatures,
  purchasedFeatures,
}) {
  const trigger = "shrink-0 gap-2 text-xs sm:text-sm";

  return (
    <Tabs
      value={featureTab}
      onValueChange={(tab) => (tab === "awaiting" ? openAwaitingFeatures() : setFeatureTab(tab))}
      className="w-full sm:w-auto"
    >
      <TabsList aria-label="Feature views" className="flex h-auto w-full justify-start overflow-x-auto sm:inline-flex sm:w-auto">
        <TabsTrigger value="discover" className={trigger}>
          <Compass className="h-4 w-4" />
          Discover Features
          <StatusBadge className="px-1.5 py-0 text-[10px]">{features.filter(isDiscoverableFeature).length}</StatusBadge>
        </TabsTrigger>
        {pendingFeatures.length > 0 && (
          <TabsTrigger value="awaiting" className={trigger}>
            <Clock3 className="h-4 w-4" />
            Awaiting confirmation
            <StatusBadge tone="warning" className="px-1.5 py-0 text-[10px]">{pendingFeatures.length}</StatusBadge>
          </TabsTrigger>
        )}
        <TabsTrigger value="manage" className={trigger}>
          <Settings2 className="h-4 w-4" />
          Manage My Features
          {purchasedFeatures.length > 0 && (
            <StatusBadge tone="primary" className="px-1.5 py-0 text-[10px]">{purchasedFeatures.length}</StatusBadge>
          )}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
