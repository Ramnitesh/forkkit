"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, HandCoins } from "lucide-react";

import { Card } from "@/components/ui/card";
import { useTenantStore } from "@/lib/business/tenant-store";
import AttendanceTiles from "@/components/business/team/attendance-tiles";
import { shiftLabel } from "@/components/business/team/shift-label";
import useSelfAttendance from "@/components/business/team/use-self-attendance";

/* A staff member's own day: today's shift and their check-in, in place of the business figures. */
export default function MyDayCard() {
  const businessHours = useTenantStore((state) => state.tenant?.businessHours);
  const { self, selfBusy, loadSelf, selfCheck } = useSelfAttendance();

  useEffect(() => {
    loadSelf();
  }, [loadSelf]);

  /* Their own earnings: any team member can read them, whatever pages they have been given. */
  const [earnings, setEarnings] = useState(null);

  useEffect(() => {
    fetch("/api/business/me/commission?days=30", { headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token")}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then(setEarnings)
      .catch(() => {});
  }, []);

  const record = self?.today;
  const shifts = self?.shiftsToday || [];

  return (
    <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Clock className="h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">My day</p>
          <p className="text-xs text-muted-foreground">
            {shiftLabel(shifts, businessHours, new Date())}
          </p>
        </div>
      </div>

      <Link href="/business/team" className="text-xs font-semibold text-primary hover:underline">
        My earnings
      </Link>

      {self && (
        <AttendanceTiles className="w-full" today={record} busy={selfBusy} onCheck={selfCheck} readOnly={self.requireBiometric} />
      )}
      {earnings && (
        <div className="flex w-full items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <HandCoins className="h-4 w-4 shrink-0 text-primary" />
          <span>
            My earnings: <strong className="text-foreground">₹{Number(earnings.earned || 0).toLocaleString("en-IN")}</strong> earned
            {" · "}
            <strong className={earnings.due > 0 ? "text-danger" : "text-foreground"}>₹{Number(earnings.due || 0).toLocaleString("en-IN")}</strong> due
          </span>
        </div>
      )}
    </Card>
  );
}
