"use client";

import { ShieldCheck, } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { toggleGrant } from "@/components/business/team/helpers";
import PermissionMatrix from "@/components/business/team/permission-matrix";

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
      saving={savingEdit}
      saveLabel="Save changes"
      bodyClassName="max-h-[min(72vh,720px)] space-y-4 overflow-y-auto overscroll-contain px-1"
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="edit-role">Role</Label>
            <select
              id="edit-role"
              className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
              value={editForm.role}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  role: e.target.value,
                })
              }
            >
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-name">Name</Label>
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
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-phone">Phone Number</Label>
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
          </div>

          {outlets.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="edit-outlet">Outlet</Label>
              <select
                id="edit-outlet"
                className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                value={editForm.outletId || ""}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    outletId: e.target.value,
                  })
                }
              >
                <option value="">Any / all outlets</option>
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="edit-resp">Responsibility</Label>
            <Input
              id="edit-resp"
              placeholder="e.g. hair stylist, kitchen, front desk"
              value={editForm.responsibility || ""}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  responsibility: e.target.value,
                })
              }
              className="h-10"
            />
          </div>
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
