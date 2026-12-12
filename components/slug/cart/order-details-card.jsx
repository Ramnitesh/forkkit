"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SimpleDateTimePicker } from "./date-time-picker";

export function OrderDetailsCard({
  isSalon,
  nameAsked,
  form,
  setForm,
  canSchedule,
  tenant,
  showStaffPreference,
  staffList,
}) {
  return (
    <article
      id="order-details"
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
    >
      <div className="border-b border-slate-100 pb-2.5">
        <h2 className="text-sm font-bold text-slate-900">
          {isSalon
            ? "Appointment details"
            : nameAsked
              ? "Your details"
              : "Order details"}
        </h2>
      </div>

      <div className="grid gap-4 pt-4 sm:grid-cols-2">
        {nameAsked && (
          <div className="sm:col-span-2">
            <Label>Name*</Label>

            <Input
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  name: e.target.value,
                }))
              }
              placeholder="Your name"
              autoComplete="name"
            />
          </div>
        )}

        {canSchedule && (
          <>
            <SimpleDateTimePicker
              isSalon={isSalon}
              value={form.scheduledAt}
              businessHours={tenant.businessHours}
              stepMinutes={Math.min(
                120,
                Math.max(15, Number(tenant.prepTimeMins) || 15),
              )}
              onChange={(value) =>
                setForm((prev) => ({
                  ...prev,
                  scheduledAt: value,
                }))
              }
            />
            {!isSalon && (
              <p className="sm:col-span-2 -mt-2 text-xs text-slate-500">
                Optional: choose a requested order time, or
                leave blank for the earliest available.
              </p>
            )}
          </>
        )}

        {showStaffPreference && staffList.length > 0 && (
          <div className="sm:col-span-2">
            <Label>Prefer a team member? (optional)</Label>

            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, staffId: "" }))
                }
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  form.staffId === ""
                    ? "border-neutral-900 bg-neutral-900 text-white"
                    : "border-neutral-200 bg-white text-neutral-600"
                }`}
              >
                Any
              </button>

              {staffList.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      staffId: member.id,
                    }))
                  }
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    form.staffId === member.id
                      ? "border-neutral-900 bg-neutral-900 text-white"
                      : "border-neutral-200 bg-white text-neutral-600"
                  }`}
                >
                  {member.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
