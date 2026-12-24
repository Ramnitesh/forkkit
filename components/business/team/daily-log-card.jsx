"use client";

import { Clock, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import { ATTENDANCE_OPTIONS, } from "@/components/business/team/constants";
import { hoursBetween } from "@/components/business/team/helpers";

import { useTenantStore } from "@/lib/business/tenant-store";
import { defaultTimes } from "@/components/business/team/default-times";
import { shiftLabel } from "@/components/business/team/shift-label";

export default function DailyLogCard({
  attendanceFor,
  member,
  shiftsFor,
  date,
  markAttendance,
  openOverride,
}) {
  const businessHours = useTenantStore((state) => state.tenant?.businessHours);
  const a = attendanceFor(member.id);

  const todayShifts = shiftsFor(
    member.id,
    new Date(`${date}T00:00:00`).getDay(),
  );

  const hours = hoursBetween(a?.checkIn, a?.checkOut);

  return (
    <Card
      className="overflow-hidden border-border p-3 shadow-sm sm:p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-2.5">
          <ProfileCircle
            name={member.name}
            phone={member.phone}
            className="h-7 w-7 text-[10px]"
          />

          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-foreground">
              {member.name || "Unnamed"}
              <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
                {member.role}
              </span>
              {member.responsibility ? (
                <span className="ml-1 text-[11px] text-muted-foreground">
                  · {member.responsibility}
                </span>
              ) : null}
            </div>

            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              {shiftLabel(todayShifts, businessHours, new Date(`${date}T00:00:00`))}
            </div>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div className="text-[8px] font-medium uppercase tracking-wide text-muted-foreground">
            {date}
          </div>
          <div className="mt-1 text-[10px] font-bold text-foreground">
            {(a &&
              `${a.checkIn || "-:-"}–${a.checkOut || "-:-"}`) ||
              "Not marked"}
          </div>
          {hours ? (
            <div className="mt-0.5 text-[9px] text-muted-foreground">
              {hours} worked
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3 border-t border-border pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {ATTENDANCE_OPTIONS.map((option) => {
            const active = a?.status === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  markAttendance(
                    member,
                    option.value,
                    defaultTimes(
                      option.value,
                      todayShifts,
                      businessHours,
                      new Date(`${date}T00:00:00`),
                    ),
                  )
                }
                className={`min-w-[48px] rounded-lg border px-2 py-1.5 text-[9px] font-semibold transition sm:text-[10px] ${
                  active
                    ? `${option.cls} border-transparent`
                    : "border-border bg-muted text-muted-foreground hover:border-border hover:bg-card"
                }`}
              >
                {option.label}
              </button>
            );
          })}

          <Button
            size="sm"
            variant="secondary"
            className="h-7 px-2.5 text-xs"
            onClick={() => openOverride(member)}
          >
            <Pencil className="mr-1 h-2.5 w-2.5" />
            Edit times
          </Button>
        </div>
      </div>
    </Card>
  );
}
