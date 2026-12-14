"use client";

import { FeatureCard } from "./feature-card";

export function FeatureGrid({
  sections,
  selected,
  openDetails,
  manageKey,
  configKey,
  closeConfig,
  closeManage,
  openConfig,
  toggleSelect,
  busyKey,
  deactivate,
  openManage,
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {sections.flatMap((section) => [
        <div
          key={`${section.id}-heading`}
          className="col-span-full mt-1 first:mt-0"
        >
          <div className="flex items-center gap-2 border-b border-border/60 pb-2 pt-3">
            <section.Icon className="h-4 w-4 text-muted-foreground" />
            <h4 className="text-sm font-bold tracking-tight">
              {section.title}
            </h4>
          </div>
        </div>,
        ...section.features.map((feature) => (
          <FeatureCard
            key={feature.key}
            feature={feature}
            selected={selected}
            openDetails={openDetails}
            manageKey={manageKey}
            configKey={configKey}
            closeConfig={closeConfig}
            closeManage={closeManage}
            openConfig={openConfig}
            toggleSelect={toggleSelect}
            busyKey={busyKey}
            deactivate={deactivate}
            openManage={openManage}
          />
        )),
      ])}
    </div>
  );
}
