"use client";

import {
  Clock,
  UserCheck,
  History,
} from "lucide-react";
import { useTenantStore } from "@/lib/business/tenant-store";
import AttendanceTiles from "@/components/business/team/attendance-tiles";
import { shiftLabel } from "@/components/business/team/shift-label";
import { Card } from "@/components/ui/card";
import { today } from "@/components/business/team/constants";
import { ATTENDANCE_TONES } from "@/components/business/team/helpers";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import ListSkeleton from "@/components/common/list-skeleton";

export default function MyAttendance({ self, selfBusy, onCheck, hoursBetween }) {
  const businessHours = useTenantStore((state) => state.tenant?.businessHours);

  if (!self) {
    return (
      <ListSkeleton />
    );
  }

  const columns = [
    { key: "date", header: "Date", cell: (r) => r.date },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusBadge tone={ATTENDANCE_TONES[r.status]} className="capitalize">{r.status}</StatusBadge>,
    },
    { key: "in", header: "Check in", cell: (r) => r.checkIn || "-" },
    { key: "out", header: "Check out", cell: (r) => r.checkOut || "-" },
    { key: "hours", header: "Hours", cell: (r) => hoursBetween(r.checkIn, r.checkOut) || "-" },
  ];

  const todayRec = self.today;
  const hours = hoursBetween(todayRec?.checkIn, todayRec?.checkOut);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-primary" />
          <h3 className="text-base font-bold">My attendance</h3>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          {self.member?.name || "You"} · {today()} ·{" "}
          {self.member?.responsibility || self.member?.role}
        </p>

        <div className="mt-4 flex items-center gap-1.5 text-sm">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <span className={self.shiftsToday?.length ? "font-medium" : "text-muted-foreground"}>
            {shiftLabel(self.shiftsToday, businessHours, new Date())}
          </span>
        </div>

        <AttendanceTiles className="mt-4" today={todayRec} busy={selfBusy} onCheck={onCheck} readOnly={self.requireBiometric} />

        {hours && (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Worked <strong className="text-foreground">{hours}</strong>
          </p>
        )}

        {self.requireBiometric && (
          <p className="mt-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Attendance is marked on the fingerprint device. Place your finger
            on it when you arrive and when you leave.
          </p>
        )}
      </Card>

      {/* HISTORY */}
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-muted-foreground" />
          <h3 className="text-base font-bold">My history</h3>
        </div>

        <div className="mt-3 max-h-80 overflow-y-auto">
          <DataList
            bare
            columns={columns}
            rows={self.history || []}
            rowKey="date"
            empty={{ icon: History, title: "No attendance records yet" }}
          />
        </div>
      </Card>
    </div>
  );
}
