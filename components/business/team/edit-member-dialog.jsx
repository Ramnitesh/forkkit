"use client";

import { ShieldCheck, } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import Modal from "@/components/ui/modal";
import { toggleGrant } from "@/components/business/team/helpers";
import PermissionMatrix from "@/components/business/team/permission-matrix";
import SelectField from "@/components/common/select-field";
import JobTitleField from "@/components/business/team/job-title-field";
import FormField from "@/components/common/form-field";

export default function EditMemberDialog({
  editFor,
  savingEdit,
  setEditFor,
  saveEdit,
  editForm,
  setEditForm,
  outlets,
  editPerms,
  setEditPerms,
}) {
  return (
    <Modal
      open={Boolean(editFor)}
      onClose={savingEdit ? undefined : () => setEditFor(null)}
      closeDisabled={savingEdit}
      maxWidth="max-w-3xl"
      title="Edit team member"
      onSave={saveEdit}
      requireChanges
      saving={savingEdit}
      saveLabel="Save changes"
      bodyClassName="max-h-[min(72vh,720px)] space-y-4 overflow-y-auto overscroll-contain px-1"
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField form label="Role" className="sm:col-span-2" value={editForm.role} onChange={(next) => setEditForm({ ...editForm, role: next })} options={[["staff", "Staff"], ["manager", "Manager"]]} />

          <FormField label="Name" htmlFor="edit-name">
            <Input
              id="edit-name"
              value={editForm.name || ""}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  name: e.target.value,
                })
              }
              className="h-10"
            />
          </FormField>

          <FormField label="Phone Number" htmlFor="edit-phone">
            <PhoneInput
              id="edit-phone"
              value={editForm.phone || ""}
              onChange={(phone) =>
                setEditForm({
                  ...editForm,
                  phone,
                })
              }
            />
          </FormField>

          {outlets.length > 0 && (
            <SelectField form label="Outlet" value={editForm.outletId || ""} onChange={(next) => setEditForm({ ...editForm, outletId: next })} options={[["", "Any / all outlets"], ...outlets.map((o) => [o.id, o.name])]} />
          )}

          <JobTitleField id="edit-resp" value={editForm.responsibility} onChange={(responsibility) => setEditForm({ ...editForm, responsibility })} />

          <FormField label="Commission (%)" htmlFor="edit-commission">
            <Input
              id="edit-commission"
              type="number"
              min="0"
              max="100"
              step="0.01"
              placeholder="e.g. 10 (optional)"
              value={editForm.commissionRate ?? ""}
              onChange={(e) => setEditForm({ ...editForm, commissionRate: e.target.value })}
              className="h-10"
            />
          </FormField>

          {editForm.role === "manager" && (
            <FormField
              label="Outlet revenue commission (%)"
              htmlFor="edit-manager-commission"
              hint="Earned on the paid revenue of the outlet they are assigned to (all outlets if none is set)."
            >
              <Input
                id="edit-manager-commission"
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="e.g. 2 (optional)"
                value={editForm.managerCommissionRate ?? ""}
                onChange={(e) => setEditForm({ ...editForm, managerCommissionRate: e.target.value })}
                className="h-10"
              />
            </FormField>
          )}
        </div>

        {editForm.role === "staff" && (
          <div className="border-t border-border pt-4">
            <div className="mb-2 flex items-start gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground">
                  Manage feature access
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Update what this staff member can view, add, edit, and
                  delete.
                </p>
              </div>
            </div>

            <PermissionMatrix
              perms={editPerms}
              onToggle={(key, action) =>
                setEditPerms((p) => toggleGrant(p, key, action))
              }
            />
          </div>
        )}

        {editForm.role === "manager" && (
          <div className="flex items-start gap-3 rounded-xl border border-info/20 bg-info-surface/50 p-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <div>
              <p className="text-xs font-bold text-foreground">
                Manager access
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Managers automatically get access to all business features
                except team management. Individual permissions are not
                required.
              </p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
