"use client";

import { UserCheck, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { today } from "@/components/business/team/constants";
import DailyLogCard from "@/components/business/team/daily-log-card";
import AttendanceHistory from "@/components/business/team/attendance-history";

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
  loadHistory,
  loadingHistory,
}) {
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center gap-2 rounded-xl border border-border bg-card p-2 shadow-sm sm:w-fit">
        <Label
          htmlFor="att-date"
          className="px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
        >
          Date
        </Label>

        <div className="relative flex-1 sm:flex-none">
          <CalendarDays className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="att-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 w-full border-0 bg-muted pl-8 pr-1 text-[11px] font-semibold shadow-none focus-visible:ring-0 sm:w-40"
          />
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setDate(today())}
          className="h-8 border-primary/10 bg-primary/5 px-2 text-[10px] font-semibold text-primary hover:bg-primary/10 hover:text-primary"
        >
          Today
        </Button>
      </div>

      {!staffData?.staff.length ? (
        <Card className="p-10 text-center">
          <UserCheck className="mx-auto h-10 w-10 text-muted-foreground/30" />
          <p className="mt-3 text-sm text-muted-foreground">
            No team members yet. Add them from the Members &amp; Roles
            tab.
          </p>
        </Card>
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
        loadHistory={loadHistory}
        loadingHistory={loadingHistory}
      />
    </div>
  );
}
