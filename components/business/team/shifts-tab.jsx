"use client";

import { Loader2, Trash2, Plus, UserCheck, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import Modal from "@/components/ui/modal";
import { DAY_LABELS, inr } from "@/components/business/team/constants";

export default function ShiftsTab({
  data,
  date,
  shiftFor,
  setShiftFor,
  shiftForm,
  setShiftForm,
  addShift,
  deleteShift,
  shiftsFor,
  shiftCount,
}) {
  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data.staff.length) {
    return (
      <Card className="p-10 text-center">
        <UserCheck className="mx-auto h-10 w-10 text-muted-foreground/30" />
        <p className="mt-3 text-sm text-muted-foreground">
          No staff yet. Add team members from the Members &amp; Roles tab.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {data.staff.map((member) => {
          const perf = data.performance?.[member.id] || {
            orders: 0,
            revenue: 0,
          };

          return (
            <Card key={member.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-2.5">
                  <ProfileCircle
                    name={member.name}
                    phone={member.phone}
                    className="h-8 w-8 text-[11px]"
                  />

                  <div>
                    <div className="text-sm font-bold">
                      {member.name || "Unnamed"}
                      <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        {member.role}
                      </span>
                      {member.responsibility ? (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          · {member.responsibility}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="h-3 w-3" />
                      {shiftCount[member.id] || 0} weekly shifts
                    </div>
                  </div>
                </div>

                <div className="max-w-[150px] shrink-0 rounded-xl bg-muted p-2.5 text-right">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    30-day
                  </div>
                  <div
                    className="break-words text-sm font-bold leading-tight tabular-nums"
                    title={`${perf.orders} orders`}
                  >
                    {perf.orders} orders
                  </div>
                  <div
                    className="break-words text-xs leading-tight text-muted-foreground tabular-nums"
                    title={inr(perf.revenue)}
                  >
                    {inr(perf.revenue)}
                  </div>
                </div>
              </div>

              {/* WEEKLY SHIFTS */}
              <div className="mt-3 flex flex-wrap gap-1">
                {DAY_LABELS.map((day, dayIndex) => {
                  const dayShifts = shiftsFor(member.id, dayIndex);

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        setShiftFor(member);
                        setShiftForm({
                          dayOfWeek: dayIndex,
                          startTime: "09:00",
                          endTime: "18:00",
                        });
                      }}
                      title={
                        dayShifts.length
                          ? dayShifts
                              .map((s) => `${s.startTime}–${s.endTime}`)
                              .join(", ")
                          : `Add ${day} shift`
                      }
                      className={`rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        dayShifts.length
                          ? "border-primary/20 bg-primary/5 text-foreground"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setShiftFor(member);
                    setShiftForm({
                      dayOfWeek: new Date(`${date}T00:00:00`).getDay(),
                      startTime: "09:00",
                      endTime: "18:00",
                    });
                  }}
                  className="rounded-lg border border-dashed px-1.5 py-1 text-muted-foreground hover:border-primary/30 hover:text-primary"
                  aria-label="Add shift"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* SHIFT DIALOG */}
      {shiftFor && (
        <Modal
          open={Boolean(shiftFor)}
          onClose={() => setShiftFor(null)}
          maxWidth="max-w-md"
          title={`Weekly shifts - ${shiftFor.name || shiftFor.phone}`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShiftFor(null)}>
                Close
              </Button>
              <Button variant="primary" onClick={addShift}>
                <Plus className="mr-1 h-4 w-4" />
                Add shift
              </Button>
            </>
          }
          bodyClassName="space-y-4"
        >
          <div className="space-y-1.5">
            {(data.shifts || [])
              .filter((s) => s.userId === shiftFor.id)
              .map((shift) => (
                <div
                  key={shift.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <span>
                    <span className="font-semibold">
                      {DAY_LABELS[shift.dayOfWeek]}
                    </span>{" "}
                    {shift.startTime}–{shift.endTime}
                  </span>

                  <button
                    type="button"
                    onClick={() => deleteShift(shift.id)}
                    className="text-danger hover:text-danger-foreground"
                    aria-label="Delete shift"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

            {!(data.shifts || []).some((s) => s.userId === shiftFor.id) && (
              <p className="text-xs text-muted-foreground">
                No shifts yet - add one below.
              </p>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Day</Label>
              <select
                className="h-9 w-full rounded-lg border bg-card px-2 text-sm"
                value={shiftForm.dayOfWeek}
                onChange={(e) =>
                  setShiftForm({
                    ...shiftForm,
                    dayOfWeek: Number(e.target.value),
                  })
                }
              >
                {DAY_LABELS.map((day, index) => (
                  <option key={day} value={index}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Start</Label>
              <Input
                type="time"
                value={shiftForm.startTime}
                onChange={(e) =>
                  setShiftForm({
                    ...shiftForm,
                    startTime: e.target.value,
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">End</Label>
              <Input
                type="time"
                value={shiftForm.endTime}
                onChange={(e) =>
                  setShiftForm({
                    ...shiftForm,
                    endTime: e.target.value,
                  })
                }
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
