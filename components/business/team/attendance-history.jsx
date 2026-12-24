"use client";

import { useState } from "react";
import { History } from "lucide-react";
import DateRangeFilter from "@/components/common/date-range-filter";
import { customRange, rangeDays } from "@/components/business/orders/date-range";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import { hoursBetween, ATTENDANCE_TONES } from "@/components/business/team/helpers";
import { FilterButton } from "@/components/common/filter-button";
import SelectField from "@/components/common/select-field";
import FormField from "@/components/common/form-field";
import { useClientPagination } from "@/components/common/use-client-pagination";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";

export default function AttendanceHistory({
  history,
  historyFrom,
  setHistoryFrom,
  historyTo,
  setHistoryTo,
  historyUser,
  setHistoryUser,
  staffData,
}) {
  const [rangeKey, setRangeKey] = useState("today");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { pageRows, pagination } = useClientPagination(history || [], `${historyFrom}|${historyTo}|${historyUser}`);
  const columns = [
    { key: "date", header: "Date", cell: (r) => r.date },
    {
      key: "member",
      header: "Member",
      cell: (r) => (
        <span className="flex items-center gap-2 font-medium">
          <ProfileCircle name={r.name} className="h-6 w-6 text-[9px]" />
          {r.name || "Unnamed"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusBadge tone={ATTENDANCE_TONES[r.status]} className="capitalize">{r.status}</StatusBadge>,
    },
    { key: "in", header: "Check in", cell: (r) => r.checkIn || "-" },
    { key: "out", header: "Check out", cell: (r) => r.checkOut || "-" },
    { key: "hours", header: "Hours", cell: (r) => hoursBetween(r.checkIn, r.checkOut) || "-" },
  ];

  return (
    <Card className="border-border p-3 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted">
          <History className="h-3 w-3 text-muted-foreground" />
        </span>
        <h3 className="text-xs font-bold text-foreground">
          Attendance history
        </h3>
        </div>

        <FilterButton
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          activeCount={[rangeKey !== "today", historyUser].filter(Boolean).length}
          contentClassName="space-y-3"
        >
          <DateRangeFilter
            variant="select"
            presets={["today", "yesterday", "last7", "thisMonth", "lastMonth"]}
            value={{ key: rangeKey, ...(customRange(historyFrom, historyTo) || {}) }}
            onChange={({ key, from, to }) => {
              const days = rangeDays(from, to);

              setRangeKey(key);
              setHistoryFrom(days.from);
              setHistoryTo(days.to);
            }}
          />

          <SelectField label="Member" value={historyUser} onChange={(next) => setHistoryUser(next)} options={[["", "Everyone"], ...(staffData?.staff || []).map((m) => [m.id, m.name || m.phone])]} />
        </FilterButton>
      </div>

      {history && (
        <div className="mt-4">
          <DataList
            bare
            columns={columns}
            rows={pageRows}
            pagination={pagination}
            empty={{ icon: History, title: "No records in this range" }}
          />
        </div>
      )}
    </Card>
  );
}
