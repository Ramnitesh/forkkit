"use client";

import ErrorAlert from "@/components/common/error-alert";
import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import StatusBadge from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useEffect, useState } from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";

import Modal from "@/components/ui/modal";
import { platformApi } from "./platformApi";

function toLocalInput(iso) {
  if (!iso) return "";

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (value) => String(value).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CouponCodeModal({
  couponCode,
  mode = "view",
  onClose,
  onRefresh,
  onDelete,
}) {
  const [editing, setEditing] = useState(mode === "edit");
  const [form, setForm] = useState({
    code: couponCode?.code || "",
    discountType: couponCode?.discountType || "percent",
    discountValue: couponCode?.discountValue ?? "",
    maxUses: couponCode?.maxUses ?? "",
    expiresAt: toLocalInput(couponCode?.expiresAt),
    active: couponCode?.active ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setEditing(mode === "edit");
    setForm({
      code: couponCode?.code || "",
      discountType: couponCode?.discountType || "percent",
      discountValue: couponCode?.discountValue ?? "",
      maxUses: couponCode?.maxUses ?? "",
      expiresAt: toLocalInput(couponCode?.expiresAt),
      active: couponCode?.active ?? true,
    });
    setError("");
  }, [couponCode, mode]);

  function updateField(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function save() {
    try {
      setSaving(true);
      setError("");

      await platformApi(null, {
        method: "POST",
        body: {
          action: "update-coupon-code",
          id: couponCode.id,
          code: form.code,
          discountType: form.discountType,
          discountValue: form.discountValue,
          maxUses: form.maxUses,
          expiresAt: form.expiresAt
            ? new Date(form.expiresAt).toISOString()
            : "",
          active: form.active,
        },
      });

      await onRefresh?.();
      onClose?.();
    } catch (err) {
      setError(err?.message || "Unable to update coupon code.");
    } finally {
      setSaving(false);
    }
  }

  const expired =
    couponCode?.expiresAt && new Date(couponCode.expiresAt).getTime() < Date.now();

  const discountLabel =
    (editing ? form.discountType : couponCode?.discountType) === "percent"
      ? `${editing ? form.discountValue : couponCode?.discountValue}% off`
      : `₹${editing ? form.discountValue : couponCode?.discountValue} off`;

  const viewFooter = (
    <>
      <Button type="button" variant="outline" className="mr-auto text-danger" onClick={() => onDelete?.(couponCode)}>
        <Trash2 className="h-4 w-4" />
        Delete
      </Button>

      <Button type="button" variant="secondary" onClick={onClose}>
        <Eye className="h-4 w-4" />
        Close
      </Button>

      <Button type="button" onClick={() => setEditing(true)}>
        <Pencil className="h-4 w-4" />
        Edit
      </Button>
    </>
  );

  return (
    <Modal
      onClose={saving ? undefined : onClose}
      closeDisabled={saving}
      maxWidth="max-w-xl"
      title={editing ? "Edit Coupon Code" : "Coupon Code"}
      description={
        editing
          ? "Update the code, discount, usage limit or expiry."
          : "Details of this coupon code and how it has been used."
      }
      onSave={save}
      requireChanges={Boolean(editing)}
      onCancel={() => (mode === "edit" ? onClose?.() : setEditing(false))}
      saving={saving}
      saveLabel="Save Changes"
      footer={editing ? undefined : viewFooter}
    >
      <ErrorAlert>{error}</ErrorAlert>

      {editing ? (
        <div className="space-y-5">
          <div>
            <label htmlFor="code-edit" className="mb-1.5 block text-sm font-medium text-foreground">Code</label>

            <Input id="code-edit" className="font-mono" value={form.code} onChange={(event) => updateField("code", event.target.value.toUpperCase())} disabled={saving} placeholder="WELCOME20" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              form
              label="Discount type"
              value={form.discountType}
              onChange={(value) => updateField("discountType", value)}
              disabled={saving}
              options={[["percent", "Percentage discount"], ["fixed", "Fixed INR discount"]]}
            />

            <div>
              <label htmlFor="value-edit" className="mb-1.5 block text-sm font-medium text-foreground">Discount value</label>

              <Input id="value-edit" type="number" min="0.01" step="0.01" value={form.discountValue} onChange={(event) => updateField("discountValue", event.target.value)} disabled={saving} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="max-edit" className="mb-1.5 block text-sm font-medium text-foreground">Max uses</label>

              <Input id="max-edit" type="number" min="1" step="1" value={form.maxUses} onChange={(event) => updateField("maxUses", event.target.value)} disabled={saving} placeholder="Unlimited" />

              <p className="mt-1 text-xs text-muted-foreground">
                Already used {couponCode?.usedCount || 0} time(s).
              </p>
            </div>

            <div>
              <label htmlFor="expiry-edit" className="mb-1.5 block text-sm font-medium text-foreground">Expires at</label>

              <Input id="expiry-edit" type="datetime-local" value={form.expiresAt} onChange={(event) => updateField("expiresAt", event.target.value)} disabled={saving} />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border p-4">
            <div>
              <div className="text-sm font-semibold text-foreground">
                Coupon availability
              </div>

              <div className="mt-1 text-xs text-muted-foreground">
                Inactive codes are rejected at checkout.
              </div>
            </div>

            <Switch
              checked={form.active}
              onCheckedChange={(checked) => updateField("active", checked)}
              disabled={saving}
              aria-label="Toggle coupon availability"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-border p-4">
            <div className="font-mono text-2xl font-bold tracking-wide text-foreground">
              {couponCode?.code}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <StatusBadge tone={!couponCode?.active ? "neutral" : expired ? "warning" : "success"}>
                {!couponCode?.active ? "Inactive" : expired ? "Expired" : "Active"}
              </StatusBadge>

              <span className="font-semibold text-foreground">
                {discountLabel}
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-muted p-3">
              <dt className="text-xs text-muted-foreground">Times used</dt>
              <dd className="mt-1 font-semibold text-foreground">
                {couponCode?.usedCount || 0}
                {couponCode?.maxUses ? ` / ${couponCode.maxUses}` : " / ∞"}
              </dd>
            </div>

            <div className="rounded-xl bg-muted p-3">
              <dt className="text-xs text-muted-foreground">Remaining</dt>
              <dd className="mt-1 font-semibold text-foreground">
                {couponCode?.maxUses
                  ? Math.max(
                      0,
                      Number(couponCode.maxUses) -
                        Number(couponCode.usedCount || 0),
                    )
                  : "Unlimited"}
              </dd>
            </div>

            <div className="rounded-xl bg-muted p-3">
              <dt className="text-xs text-muted-foreground">Expires</dt>
              <dd className="mt-1 font-semibold text-foreground">
                {formatDate(couponCode?.expiresAt)}
              </dd>
            </div>

            <div className="rounded-xl bg-muted p-3">
              <dt className="text-xs text-muted-foreground">Created</dt>
              <dd className="mt-1 font-semibold text-foreground">
                {formatDate(couponCode?.createdAt)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </Modal>
  );
}
