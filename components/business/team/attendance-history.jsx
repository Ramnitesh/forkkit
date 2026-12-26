"use client";

import { useState } from "react";
import { ChevronDown, History } from "lucide-react";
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
import ListSkeleton from "@/components/common/list-skeleton";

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

  const rangeFilter = (variant) => (
    <DateRangeFilter
      variant={variant}
      presets={["today", "yesterday", "last7", "thisMonth", "lastMonth"]}
      label="Date range"
      value={{ key: rangeKey, ...(customRange(historyFrom, historyTo) || {}) }}
      onChange={({ key, from, to }) => {
        const days = rangeDays(from, to);

        setRangeKey(key);
        setHistoryFrom(days.from);
        setHistoryTo(days.to);
      }}
    />
  );

  const memberFilter = (
    <SelectField
      label="Member"
      value={historyUser}
      onChange={(next) => setHistoryUser(next)}
      options={[["", "Everyone"], ...(staffData?.staff || []).map((m) => [m.id, m.name || m.phone])]}
    />
  );

  /* The desktop member dropdown is shaped like the date chips beside it. */
  const memberChip = (
    <span className="relative inline-block">
      <select
        aria-label="Member"
        value={historyUser}
        onChange={(event) => setHistoryUser(event.target.value)}
        /* Fit the chosen name, not the longest one in the list. */
        style={{ fieldSizing: "content" }}
        className={`appearance-none rounded-full border py-1.5 pl-3.5 pr-7 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          historyUser ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-muted"
        }`}
      >
        <option value="">Everyone</option>
        {(staffData?.staff || []).map((m) => (
          <option key={m.id} value={m.id}>
            {m.name || m.phone}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
    </span>
  );

  return (
    <Card className="border-border p-3 shadow-sm sm:px-5 sm:py-3">
      <div className="mb-1 flex flex-col gap-2 border-b border-border pb-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted">
            <History className="h-3.5 w-3.5 text-muted-foreground" />
          </span>
          <h3 className="text-sm font-semibold text-foreground">Attendance history</h3>
        </div>

        {/* Desktop spreads the choices out as chips with no titles; a phone keeps them behind the Filters button. */}
        <div className="hidden flex-wrap items-center gap-3 sm:flex">
          {rangeFilter("chips")}
          {memberChip}
        </div>

        <div className="sm:hidden">
          <FilterButton
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            activeCount={[rangeKey !== "today", historyUser].filter(Boolean).length}
            contentClassName="space-y-3"
          >
            {rangeFilter("select")}
            {memberFilter}
          </FilterButton>
        </div>
      </div>

      <div className="mt-2">
        {history ? (
          <DataList
            bare
            columns={columns}
            rows={pageRows}
            pagination={pagination}
            empty={{ icon: History, title: "No records in this range" }}
          />
        ) : (
          <ListSkeleton rows={3} />
        )}
      </div>
    </Card>
  );
}
