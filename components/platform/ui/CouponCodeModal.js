"use client";

import { useEffect, useState } from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";

import Modal from "./Modal";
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

  return (
    <Modal onClose={saving ? undefined : onClose} maxWidth="max-w-xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {editing ? "Edit Coupon Code" : "Coupon Code"}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {editing
              ? "Update the code, discount, usage limit or expiry."
              : "Details of this coupon code and how it has been used."}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Close"
          className="h-9 w-9 rounded-lg text-xl border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          ×
        </button>
      </div>

      {error && (
        <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {editing ? (
        <div className="mt-6 space-y-5">
          <div>
            <label className="text-sm font-medium text-slate-700">Code</label>

            <input
              value={form.code}
              onChange={(event) =>
                updateField("code", event.target.value.toUpperCase())
              }
              disabled={saving}
              placeholder="WELCOME20"
              className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 font-mono outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-700">
                Discount type
              </label>

              <select
                value={form.discountType}
                onChange={(event) =>
                  updateField("discountType", event.target.value)
                }
                disabled={saving}
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="percent">Percentage discount</option>
                <option value="fixed">Fixed INR discount</option>
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Discount value
              </label>

              <input
                type="number"
                min="0.01"
                step="0.01"
                value={form.discountValue}
                onChange={(event) =>
                  updateField("discountValue", event.target.value)
                }
                disabled={saving}
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-700">
                Max uses
              </label>

              <input
                type="number"
                min="1"
                step="1"
                value={form.maxUses}
                onChange={(event) => updateField("maxUses", event.target.value)}
                disabled={saving}
                placeholder="Unlimited"
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />

              <p className="mt-1 text-xs text-slate-400">
                Already used {couponCode?.usedCount || 0} time(s).
              </p>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Expires at
              </label>

              <input
                type="datetime-local"
                value={form.expiresAt}
                onChange={(event) =>
                  updateField("expiresAt", event.target.value)
                }
                disabled={saving}
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Coupon availability
              </div>

              <div className="mt-1 text-xs text-slate-500">
                Inactive codes are rejected at checkout.
              </div>
            </div>

            <button
              type="button"
              onClick={() => updateField("active", !form.active)}
              disabled={saving}
              aria-label="Toggle coupon availability"
              className={`relative h-6 w-11 rounded-full transition ${ form.active ? "bg-indigo-600" : "bg-slate-300" } disabled:opacity-50`}
            >
              <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${ form.active ? "left-6" : "left-1" }`}
              />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="font-mono text-2xl font-bold tracking-wide text-slate-900">
              {couponCode?.code}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  !couponCode?.active
                    ? "bg-slate-100 text-slate-500"
                    : expired
                      ? "bg-amber-50 text-amber-700"
                      : "bg-green-50 text-green-700"
                }`}
              >
                {!couponCode?.active
                  ? "Inactive"
                  : expired
                    ? "Expired"
                    : "Active"}
              </span>

              <span className="font-semibold text-slate-700">
                {discountLabel}
              </span>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Times used</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {couponCode?.usedCount || 0}
                {couponCode?.maxUses ? ` / ${couponCode.maxUses}` : " / ∞"}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Remaining</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {couponCode?.maxUses
                  ? Math.max(
                      0,
                      Number(couponCode.maxUses) -
                        Number(couponCode.usedCount || 0),
                    )
                  : "Unlimited"}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Expires</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {formatDate(couponCode?.expiresAt)}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Created</dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {formatDate(couponCode?.createdAt)}
              </dd>
            </div>
          </dl>
        </div>
      )}

      <div className="mt-7 flex flex-wrap justify-end gap-3">
        {editing ? (
          <>
            <button
              type="button"
              onClick={() => (mode === "edit" ? onClose?.() : setEditing(false))}
              disabled={saving}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onDelete?.(couponCode)}
              className="mr-auto inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
            >
              <Eye className="h-4 w-4" />
              Close
            </button>

            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
