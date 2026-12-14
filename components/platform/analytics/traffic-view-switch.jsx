"use client";

import FilterChips from "@/components/common/filter-chips";

export default function TrafficViewSwitch({ handleTrafficViewChange, trafficView }) {
  return (
    <FilterChips
      label="Traffic view"
      value={trafficView}
      onChange={handleTrafficViewChange}
      options={[["overview", "Overview"], ["visitors", "Visitor journeys"]]}
    />
  );
}
