"use client";

import { useState } from "react";
import { AlertTriangle, ShieldCheck, ShieldOff } from "lucide-react";

import ConfirmDialog from "@/components/ui/confirm-dialog";
import { platformApi } from "./platformApi";

/**
 * Per-tenant access control.
 *
 * Suspension is a reversible flag, not a delete: the store's login,
 * private APIs, storefront, checkout and bookings all stop working,
 * and restoring puts everything back exactly as it was. The copy here
 * says so explicitly, because "delete" and "suspend" look identical
 * in most admin UIs and this one is not.
 */
export default function TenantAccessPanel({ tenant, onChanged }) {
  const [reason, setReason] = useState(tenant?.suspensionReason || "");

  const [confirm, setConfirm] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isSuspended = tenant?.status === "suspended";

  async function apply(nextStatus) {
    setConfirm(null);
    setError("");
    setMessage("");

    try {
      setWorking(true);

      await platformApi("set-tenant-access", {
        method: "PUT",
        body: {
          tenantId: tenant.id,
          status: nextStatus,
          reason: nextStatus === "suspended" ? reason.trim() : null,
        },
      });

      setMessage(
        nextStatus === "suspended"
          ? `${tenant.name} is suspended. Access is blocked immediately.`
          : `${tenant.name} has been restored.`,
      );

      setReason("");

      await onChanged?.();
    } catch (err) {
      console.error("Tenant access error:", err);

      setError(err?.message || "Unable to update access.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div>
      <div
        className={`rounded-xl border p-4 ${
          isSuspended
            ? "border-red-200 bg-red-50/60"
            : "border-emerald-200 bg-emerald-50/60"
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`shrink-0 h-9 w-9 rounded-full flex items-center justify-center ${
              isSuspended ? "bg-red-100" : "bg-emerald-100"
            }`}
          >
            {isSuspended ? (
              <ShieldOff className="h-4.5 w-4.5 text-red-600" />
            ) : (
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-600" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3
              className={`font-semibold ${
                isSuspended ? "text-red-900" : "text-emerald-900"
              }`}
            >
              {isSuspended ? "Access suspended" : "Access active"}
            </h3>

            <p
              className={`mt-1 text-sm ${
                isSuspended ? "text-red-700" : "text-emerald-700"
              }`}
            >
              {isSuspended
                ? "This business cannot sign in, and its storefront, checkout and bookings are closed. All of its data is kept."
                : "This business can sign in and its storefront is live."}
            </p>

            {isSuspended && tenant?.suspendedAt && (
              <p className="mt-1.5 text-xs text-red-600">
                Since {new Date(tenant.suspendedAt).toLocaleString("en-IN")}
              </p>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p className="mt-4 text-sm font-medium text-red-600">{error}</p>
      )}

      {message && (
        <p className="mt-4 text-sm font-medium text-emerald-700">{message}</p>
      )}

      {!isSuspended && (
        <div className="mt-5">
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Reason (shown to the business)
          </label>

          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="e.g. Payment overdue — contact support to restore"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-indigo-400 resize-none"
          />

          <p className="mt-1.5 text-xs text-slate-400">
            The owner sees this on the login screen. Leave blank for a
            generic message.
          </p>

          <button
            type="button"
            disabled={working}
            onClick={() => setConfirm("suspended")}
            className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShieldOff className="h-4 w-4" />
            {working ? "Working..." : "Suspend access"}
          </button>
        </div>
      )}

      {isSuspended && (
        <button
          type="button"
          disabled={working}
          onClick={() => setConfirm("active")}
          className="mt-5 inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ShieldCheck className="h-4 w-4" />
          {working ? "Working..." : "Restore access"}
        </button>
      )}

      <ConfirmDialog
        open={confirm === "suspended"}
        title="Suspend this business?"
        message={
          <>
            <span className="font-semibold text-red-600">{tenant?.name}</span>{" "}
            will immediately lose access everywhere — the owner and
            staff cannot sign in, the dashboard is closed, and the
            public storefront, checkout and bookings all return an
            error.
            <br />
            <span className="font-medium">
              Nothing is deleted. Restoring access brings it straight
              back.
            </span>
          </>
        }
        confirmText={working ? "Suspending..." : "Suspend access"}
        cancelText="Cancel"
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => apply("suspended")}
      />

      <ConfirmDialog
        open={confirm === "active"}
        title="Restore access?"
        message={
          <>
            <span className="font-semibold">{tenant?.name}</span> will
            be able to sign in and its storefront will be live again.
            Features it had before the suspension are untouched.
          </>
        }
        confirmText={working ? "Restoring..." : "Restore access"}
        cancelText="Cancel"
        destructive={false}
        onCancel={() => setConfirm(null)}
        onConfirm={() => apply("active")}
      />
    </div>
  );
}
