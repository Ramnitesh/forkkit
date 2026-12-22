"use client";

import {
  Loader2,
  Clock,
  UserCheck,
  LogIn,
  LogOut,
  History,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { today } from "@/components/business/team/constants";
import { ATTENDANCE_TONES } from "@/components/business/team/helpers";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import ListSkeleton from "@/components/common/list-skeleton";

export default function MyAttendance({ self, selfBusy, onCheck, hoursBetween }) {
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
  const checkedIn = Boolean(todayRec?.checkIn);
  const checkedOut = Boolean(todayRec?.checkOut);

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
          {self.shiftsToday?.length ? (
            <span className="font-medium">
              {self.shiftsToday
                .map((s) => `${s.startTime}–${s.endTime}`)
                .join(", ")}
            </span>
          ) : (
            <span className="text-muted-foreground">No shift today</span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-muted p-3 text-center">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Check in
            </div>
            <div className="mt-0.5 text-lg font-bold">
              {todayRec?.checkIn || "-:-"}
            </div>
          </div>

          <div className="rounded-xl bg-muted p-3 text-center">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Check out
            </div>
            <div className="mt-0.5 text-lg font-bold">
              {todayRec?.checkOut || "-:-"}
            </div>
          </div>

          <div className="rounded-xl bg-muted p-3 text-center">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Worked
            </div>
            <div className="mt-0.5 text-lg font-bold">{hours || "-"}</div>
          </div>
        </div>

        {self.requireBiometric ? (
          <p className="mt-5 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Attendance is marked on the fingerprint device. Place your finger
            on it when you arrive and when you leave.
          </p>
        ) : (
          <div className="mt-5 flex gap-2">
            <Button
              className="flex-1"
              variant={checkedIn ? "secondary" : "primary"}
              disabled={checkedIn || selfBusy === "checkIn"}
              onClick={() => onCheck("checkIn")}
            >
              {selfBusy === "checkIn" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="mr-2 h-4 w-4" />
              )}
              {checkedIn ? "Checked in" : "Check in"}
            </Button>

            <Button
              className="flex-1"
              variant={!checkedIn || checkedOut ? "secondary" : "primary"}
              disabled={!checkedIn || checkedOut || selfBusy === "checkOut"}
              onClick={() => onCheck("checkOut")}
            >
              {selfBusy === "checkOut" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="mr-2 h-4 w-4" />
              )}
              {checkedOut ? "Checked out" : "Check out"}
            </Button>
          </div>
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
