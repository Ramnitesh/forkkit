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
