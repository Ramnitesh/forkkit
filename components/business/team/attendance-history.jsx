"use client";

import { useState } from "react";
import { Loader2, History, } from "lucide-react";
import { Button } from "@/components/ui/button";
import DateRangeFilter from "@/components/common/date-range-filter";
import { customRange, rangeDays } from "@/components/business/orders/date-range";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import { hoursBetween, ATTENDANCE_TONES } from "@/components/business/team/helpers";
import SelectField from "@/components/common/select-field";
import FormField from "@/components/common/form-field";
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
  loadHistory,
  loadingHistory,
}) {
  const [rangeKey, setRangeKey] = useState("custom");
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
      <div className="mb-3 flex items-center gap-2 border-b border-border pb-3">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted">
          <History className="h-3 w-3 text-muted-foreground" />
        </span>
        <h3 className="text-xs font-bold text-foreground">
          Attendance history
        </h3>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <DateRangeFilter
          presets={["today", "yesterday", "last7", "thisMonth", "lastMonth"]}
          value={{ key: rangeKey, ...(customRange(historyFrom, historyTo) || {}) }}
          onChange={({ key, from, to }) => {
            const days = rangeDays(from, to);

            setRangeKey(key);
            setHistoryFrom(days.from);
            setHistoryTo(days.to);
          }}
        />

        <SelectField form label="Member" value={historyUser} onChange={(next) => setHistoryUser(next)} options={[["", "Everyone"], ...(staffData?.staff || []).map((m) => [m.id, m.name || m.phone])]} />

        <Button
          variant="secondary"
          onClick={loadHistory}
          disabled={loadingHistory}
          className="col-span-2 w-full sm:col-span-1 sm:w-auto"
        >
          {loadingHistory && (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          )}
          Load records
        </Button>
      </div>

      {history && (
        <div className="mt-4">
          <DataList
            bare
            columns={columns}
            rows={history}
            empty={{ icon: History, title: "No records in this range" }}
          />
        </div>
      )}
    </Card>
  );
}
