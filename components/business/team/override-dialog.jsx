"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { ATTENDANCE_OPTIONS } from "@/components/business/team/constants";

export default function OverrideDialog({
  overrideFor,
  savingOverride,
  setOverrideFor,
  date,
  saveOverride,
  overrideForm,
  setOverrideForm,
}) {
  return (
    <Modal
      open={Boolean(overrideFor)}
      onClose={savingOverride ? undefined : () => setOverrideFor(null)}
      closeDisabled={savingOverride}
      maxWidth="max-w-md"
      title={`Attendance - ${
        overrideFor.name || overrideFor.phone
      } · ${date}`}
      onSave={saveOverride}
      saving={savingOverride}
      saveLabel="Save"
      bodyClassName="space-y-3"
    >
      <div className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="ov-status">Status</Label>
          <select
            id="ov-status"
            className="h-9 w-full rounded-lg border bg-card px-2 text-sm"
            value={overrideForm.status}
            onChange={(e) =>
              setOverrideForm({
                ...overrideForm,
                status: e.target.value,
              })
            }
          >
            {ATTENDANCE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <Label htmlFor="ov-checkin">Check in (HH:MM)</Label>
            <Input
              id="ov-checkin"
              type="time"
              value={overrideForm.checkIn}
              onChange={(e) =>
                setOverrideForm({
                  ...overrideForm,
                  checkIn: e.target.value,
                })
              }
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="ov-checkout">Check out (HH:MM)</Label>
            <Input
              id="ov-checkout"
              type="time"
              value={overrideForm.checkOut}
              onChange={(e) =>
                setOverrideForm({
                  ...overrideForm,
                  checkOut: e.target.value,
                })
              }
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="ov-note">Note</Label>
          <Input
            id="ov-note"
            value={overrideForm.note}
            onChange={(e) =>
              setOverrideForm({
                ...overrideForm,
                note: e.target.value,
              })
            }
          />
        </div>
      </div>
    </Modal>
  );
}
