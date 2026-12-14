"use client";

import { ShieldCheck, } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { toggleGrant } from "@/components/business/team/helpers";
import PermissionMatrix from "@/components/business/team/permission-matrix";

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
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="add-role">Role</Label>
            <select
              id="add-role"
              className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="staff">
                Staff - grant specific permissions
              </option>
              <option value="manager">Manager - full access</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="add-name">Name</Label>
            <Input
              id="add-name"
              placeholder="Priya Sharma"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-10"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="add-phone">Phone (login)</Label>
            <PhoneInput
              id="add-phone"
              value={form.phone}
              onChange={(phone) => setForm({ ...form, phone })}
            />
          </div>

          {outlets.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="add-outlet">Outlet</Label>
              <select
                id="add-outlet"
                className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                value={form.outletId}
                onChange={(e) =>
                  setForm({ ...form, outletId: e.target.value })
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
            <Label htmlFor="add-resp">Responsibility (optional)</Label>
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
          </div>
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
