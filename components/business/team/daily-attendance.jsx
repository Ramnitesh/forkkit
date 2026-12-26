"use client";

import { UserCheck, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { today } from "@/components/business/team/constants";
import DailyLogCard from "@/components/business/team/daily-log-card";
import AttendanceHistory from "@/components/business/team/attendance-history";
import EmptyState from "@/components/common/empty-state";

/* The day before or after a YYYY-MM-DD date. */
function shiftDate(value, days) {
  const [year, month, day] = String(value).split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export default function DailyAttendance({
  history,
  date,
  setDate,
  staffData,
  attendanceFor,
  shiftsFor,
  markAttendance,
  openOverride,
  historyFrom,
  setHistoryFrom,
  historyTo,
  setHistoryTo,
  historyUser,
  setHistoryUser,
}) {
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex w-fit max-w-full items-center gap-1.5 rounded-xl border border-border bg-card p-1.5 shadow-sm sm:gap-2 sm:p-2">
        <Label
          htmlFor="att-date"
          className="sr-only px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:not-sr-only"
        >
          Date
        </Label>

        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Previous day"
          onClick={() => setDate(shiftDate(date, -1))}
          className="h-8 w-8 shrink-0 p-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <div className="relative">
          <CalendarDays className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="att-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 w-[8.75rem] border-0 bg-muted pl-8 pr-1 text-[11px] font-semibold shadow-none focus-visible:ring-0 sm:w-40"
          />
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Next day"
          disabled={date >= today()}
          onClick={() => setDate(shiftDate(date, 1))}
          className="h-8 w-8 shrink-0 p-0"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setDate(today())}
          className="h-8 shrink-0 border-primary/10 bg-primary/5 px-2 text-[10px] font-semibold text-primary hover:bg-primary/10 hover:text-primary"
        >
          Today
        </Button>
      </div>

      {!staffData?.staff.length ? (
        <EmptyState icon={UserCheck} title="No team members yet" description="Add them from the Members & Roles tab." />
      ) : (
        <section>
          <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Daily log ({staffData.staff.length}{" "}
            {staffData.staff.length === 1 ? "member" : "members"})
          </p>

          <div className="grid gap-2.5 lg:grid-cols-2">
            {staffData.staff.map((member) => (
              <DailyLogCard
                key={member.id}
                attendanceFor={attendanceFor}
                member={member}
                shiftsFor={shiftsFor}
                date={date}
                markAttendance={markAttendance}
                openOverride={openOverride}
              />
            ))}
          </div>
        </section>
      )}

      {/* HISTORY */}
      <AttendanceHistory
        history={history}
        historyFrom={historyFrom}
        setHistoryFrom={setHistoryFrom}
        historyTo={historyTo}
        setHistoryTo={setHistoryTo}
        historyUser={historyUser}
        setHistoryUser={setHistoryUser}
        staffData={staffData}
      />
    </div>
  );
}
