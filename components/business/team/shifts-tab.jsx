"use client";

import { Trash2, Plus, UserCheck, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import Modal from "@/components/ui/modal";
import { DAY_LABELS, inr } from "@/components/business/team/constants";
import SelectField from "@/components/common/select-field";
import FormField from "@/components/common/form-field";
import EmptyState from "@/components/common/empty-state";
import ListSkeleton from "@/components/common/list-skeleton";
import StatusBadge from "@/components/common/status-badge";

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
      <ListSkeleton />
    );
  }

  if (!data.staff.length) {
    return (
      <EmptyState icon={UserCheck} title="No staff yet" description="Add team members from the Members & Roles tab." />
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
                      <StatusBadge className="ml-2 capitalize">{member.role}</StatusBadge>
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

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteShift(shift.id)}
                    className="h-7 w-7 text-danger hover:bg-danger-surface hover:text-danger"
                    aria-label="Delete shift"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}

            {!(data.shifts || []).some((s) => s.userId === shiftFor.id) && (
              <p className="text-xs text-muted-foreground">
                No shifts yet - add one below.
              </p>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <SelectField form label="Day" value={shiftForm.dayOfWeek} onChange={(next) => setShiftForm({ ...shiftForm, dayOfWeek: Number(next) })} options={DAY_LABELS.map((day, index) => [index, day])} />

            <FormField label="Start">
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
            </FormField>

            <FormField label="End">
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
            </FormField>
          </div>
        </Modal>
      )}
    </div>
  );
}
