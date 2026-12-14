"use client";

import { Input } from "@/components/ui/input";
import Modal from "@/components/ui/modal";
import { ATTENDANCE_OPTIONS } from "@/components/business/team/constants";
import SelectField from "@/components/common/select-field";
import FormField from "@/components/common/form-field";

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
        <SelectField form label="Status" value={overrideForm.status} onChange={(next) => setOverrideForm({ ...overrideForm, status: next })} options={ATTENDANCE_OPTIONS.map((o) => [o.value, o.label])} />

        <div className="grid grid-cols-2 gap-2">
          <FormField label="Check in (HH:MM)" htmlFor="ov-checkin">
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
          </FormField>

          <FormField label="Check out (HH:MM)" htmlFor="ov-checkout">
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
          </FormField>
        </div>

        <FormField label="Note" htmlFor="ov-note">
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
        </FormField>
      </div>
    </Modal>
  );
}
