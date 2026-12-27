"use client";

/* The customer's name, contact details and actions, or the edit form. */

import { CalendarDays, Crown, Edit3, Loader2, MessageCircle, Phone, QrCode, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import DetailHeaderCard from "@/components/common/detail-header-card";
import RowActions from "@/components/common/row-actions";
import StatusBadge from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { date, getTimeAgo } from "./format";

export function CustomerProfileCard({
  customer,
  editing,
  setEditing,
  form,
  setForm,
  initials,
  phone,
  membershipEnabled,
  activeMembership,
  saving,
  save,
  startEditing,
  toggleActive,
  onDelete = null,
  onShowQr = null,
}) {
  /* The crown shows in every mode while the customer holds a plan. */
  const avatar = (
    <div className="relative shrink-0">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-primary-foreground sm:h-14 sm:w-14 sm:text-xl">
        {initials}
      </div>
      {membershipEnabled && activeMembership && (
        <span
          role="img"
          aria-label={`${activeMembership.planName} member, valid until ${date(activeMembership.expiresAt)}`}
          title={`${activeMembership.planName} member · valid until ${date(activeMembership.expiresAt)}`}
          className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-warning text-primary-foreground shadow-sm"
        >
          <Crown className="h-3 w-3" />
        </span>
      )}
    </div>
  );

  if (!editing) {
    const digits = phone.replace(/\D/g, "");
    const actions = [
      { label: "Edit", icon: Edit3, onSelect: startEditing },
      { label: "Call", icon: Phone, onSelect: () => (window.location.href = `tel:${phone}`) },
      { label: "WhatsApp", icon: MessageCircle, onSelect: () => window.open(`https://web.whatsapp.com/send?phone=${digits}`, "_blank", "noopener,noreferrer") },
      onShowQr && { label: "QR", icon: QrCode, onSelect: onShowQr },
      {
        label: customer.isActive === false ? "Activate" : "Deactivate",
        icon: customer.isActive === false ? ShieldCheck : ShieldOff,
        onSelect: toggleActive,
        destructive: customer.isActive !== false,
      },
      onDelete && { label: "Delete", icon: Trash2, onSelect: onDelete, destructive: true },
    ];
    return (
      <DetailHeaderCard
        label="Customer details"
        title={customer.name || "Unnamed customer"}
        lines={[
          { icon: Phone, text: [customer.phone, customer.email].filter(Boolean).join(" · ") },
          membershipEnabled && activeMembership
            ? { icon: Crown, text: `${activeMembership.planName} member · valid until ${date(activeMembership.expiresAt)}` }
            : null,
          {
            icon: CalendarDays,
            text: `Joined ${date(customer.createdAt)} · Source ${customer.source || "-"} · Last seen ${getTimeAgo(customer.lastSeenAt)}`,
          },
        ]}
        status={
          <StatusBadge tone={customer.isActive === false ? "danger" : "success"}>
            {customer.isActive === false ? "Inactive" : "Active"}
          </StatusBadge>
        }
        actions={<RowActions actions={actions} showLabel desktopAll />}
      />
    );
  }

  return (
    <Card className="border-border shadow-none">
      {editing ? (
        <div className="p-4 sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            {avatar}
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-foreground">
                {customer.name || "Unnamed customer"}
              </h1>
              <p className="text-sm text-muted-foreground">Edit profile</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder="Name"
              />
            </div>
            <div>
              <Label>Phone</Label>
              <PhoneInput
                value={form.phone}
                onChange={(value) => setForm({ ...form, phone: value })}
              />
            </div>
            {/* Email input removed */}
            <div>
              <Label>GSTIN (optional)</Label>
              <Input
                value={form.gstin || ""}
                maxLength={15}
                onChange={(event) =>
                  setForm({ ...form, gstin: event.target.value.toUpperCase() })
                }
                placeholder="For a business customer"
              />
            </div>
            <div>
              <Label>Business name (optional)</Label>
              <Input
                value={form.legalName || ""}
                onChange={(event) =>
                  setForm({ ...form, legalName: event.target.value })
                }
                placeholder="Printed on their tax invoice"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditing(false);
                setForm({
                  name: customer.name || "",
                  phone: customer.phone || "",
                  email: customer.email || "",
                  gstin: customer.gstin || "",
                  legalName: customer.legalName || "",
                });
              }}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={save} disabled={saving}>
              {saving && (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              )}
              Save changes
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
