"use client";

/* The customer's name, contact details and actions, or the edit form. */

import { Crown, Edit3, Loader2, Mail, Phone, QrCode } from "lucide-react";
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
      ) : (
        <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            {avatar}
            <div className="min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="min-w-0 truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {customer.name || "Unnamed customer"}
                </h1>
                <StatusBadge tone={customer.isActive === false ? "danger" : "success"}>
                  {customer.isActive === false ? "Inactive" : "Active"}
                </StatusBadge>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span className="inline-flex min-w-0 items-center gap-1">
                  <Phone className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{customer.phone}</span>
                </span>
                {customer.email && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{customer.email}</span>
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                <span className="flex items-baseline gap-1.5">
                  <span className="text-muted-foreground">Joined</span>
                  <span className="font-semibold text-foreground">
                    {date(customer.createdAt)}
                  </span>
                </span>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-muted-foreground">Source</span>
                  <span className="font-semibold capitalize text-foreground">
                    {customer.source || "-"}
                  </span>
                </span>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-muted-foreground">Last seen</span>
                  <span className="font-semibold text-foreground">
                    {getTimeAgo(customer.lastSeenAt)}
                  </span>
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:justify-end">
            <div className="contents">
              <Button asChild size="sm" className="h-10 sm:h-9">
                <a href={`tel:${phone}`}>
                  <Phone className="mr-1.5 h-3.5 w-3.5" />
                  Call
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-10 sm:h-9"
              >
                <a
                  href={`https://web.whatsapp.com/send?phone=${phone.replace(/\D/g, "")}`}
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-10 sm:h-9"
                onClick={startEditing}
              >
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
              {onShowQr && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-10 sm:h-9"
                  onClick={onShowQr}
                >
                  <QrCode className="mr-1.5 h-3.5 w-3.5" />
                  QR
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className={`h-10 sm:h-9 ${customer.isActive === false ? "text-success" : "text-danger"}`}
                onClick={toggleActive}
              >
                {customer.isActive === false ? "Activate" : "Deactivate"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
