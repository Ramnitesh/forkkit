"use client";

import { ShieldCheck, } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import Modal from "@/components/ui/modal";
import { toggleGrant } from "@/components/business/team/helpers";
import PermissionMatrix from "@/components/business/team/permission-matrix";
import SelectField from "@/components/common/select-field";
import FormField from "@/components/common/form-field";

export default function AddMemberDialog({
  showAdd,
  adding,
  setShowAdd,
  addMember,
  form,
  setForm,
  outlets,
  newPerms,
  setNewPerms,
}) {
  return (
    <Modal
      open={showAdd}
      onClose={adding ? undefined : () => setShowAdd(false)}
      closeDisabled={adding}
      maxWidth="max-w-3xl"
      title="Add team member"
      onSave={addMember}
      saving={adding}
      saveLabel="Add member"
      bodyClassName="max-h-[min(72vh,720px)] space-y-4 overflow-y-auto overscroll-contain px-1"
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField form label="Role" className="sm:col-span-2" value={form.role} onChange={(next) => setForm({ ...form, role: next })} options={[["staff", "Staff - grant specific permissions"], ["manager", "Manager - full access"]]} />

          <FormField label="Name" htmlFor="add-name">
            <Input
              id="add-name"
              placeholder="Priya Sharma"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-10"
            />
          </FormField>

          <FormField label="Phone (login)" htmlFor="add-phone">
            <PhoneInput
              id="add-phone"
              value={form.phone}
              onChange={(phone) => setForm({ ...form, phone })}
            />
          </FormField>

          {outlets.length > 0 && (
            <SelectField form label="Outlet" value={form.outletId} onChange={(next) => setForm({ ...form, outletId: next })} options={[["", "Any / all outlets"], ...outlets.map((o) => [o.id, o.name])]} />
          )}

          <FormField label="Responsibility (optional)" htmlFor="add-resp">
            <Input
              id="add-resp"
              placeholder="e.g. hair stylist, kitchen, front desk"
              value={form.responsibility}
              onChange={(e) =>
                setForm({
                  ...form,
                  responsibility: e.target.value,
                })
              }
              className="h-10"
            />
          </FormField>
        </div>

        {form.role === "staff" && (
          <div className="border-t border-border pt-4">
            <div className="mb-2 flex items-start gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground">
                  Set feature access
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Select the actions this staff member can perform. You can
                  change these permissions later.
                </p>
              </div>
            </div>

            <PermissionMatrix
              perms={newPerms}
              onToggle={(key, action) =>
                setNewPerms((p) => toggleGrant(p, key, action))
              }
            />
          </div>
        )}

        {form.role === "manager" && (
          <div className="flex items-start gap-3 rounded-xl border border-info/20 bg-info-surface/50 p-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <div>
              <p className="text-xs font-bold text-foreground">
                Manager access
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Managers automatically get access to all business features
                except team management.
              </p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
