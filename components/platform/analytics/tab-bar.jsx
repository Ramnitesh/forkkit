"use client";

import { Button } from "@/components/ui/button";
import FilterChips from "@/components/common/filter-chips";

import { ArrowUpToLine } from "lucide-react";
import { RANGES } from "@/components/platform/analytics/constants";
import { downloadTrafficCsv } from "@/components/platform/analytics/csv";

export default function TabBar({
  setTab,
  tab,
  traffic,
  dateFrom,
  dateTo,
  selectQuickRange,
  days,
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <FilterChips
        label="Analytics section"
        value={tab}
        onChange={setTab}
        options={[["traffic", "Traffic"], ["tenants", "Tenant activity"]]}
      />

      {tab === "traffic" && (
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => downloadTrafficCsv(traffic, dateFrom, dateTo)}
            disabled={!traffic}
          >
            <ArrowUpToLine className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <FilterChips
            label="Date range"
            value={days}
            onChange={selectQuickRange}
            options={RANGES.map((range) => [range.days, range.label])}
          />
        </span>
      )}
    </div>
  );
}
