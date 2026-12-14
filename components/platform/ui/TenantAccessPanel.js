"use client";

import ErrorAlert from "@/components/common/error-alert";
import FormField from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
        className={`rounded-xl border p-4 ${ isSuspended ? "border-danger/20 bg-danger-surface" : "border-success/20 bg-success-surface" }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`shrink-0 h-9 w-9 rounded-full flex items-center justify-center ${ isSuspended ? "bg-danger-surface" : "bg-success-surface" }`}
          >
            {isSuspended ? (
              <ShieldOff className="h-4.5 w-4.5 text-danger" />
            ) : (
              <ShieldCheck className="h-4.5 w-4.5 text-success" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3
              className={`font-semibold ${ isSuspended ? "text-danger" : "text-success" }`}
            >
              {isSuspended ? "Access suspended" : "Access active"}
            </h3>

            <p
              className={`mt-1 text-sm ${ isSuspended ? "text-danger" : "text-success" }`}
            >
              {isSuspended
                ? "This business cannot sign in, and its storefront, checkout and bookings are closed. All of its data is kept."
                : "This business can sign in and its storefront is live."}
            </p>

            {isSuspended && tenant?.suspendedAt && (
              <p className="mt-1.5 text-xs text-danger">
                Since {new Date(tenant.suspendedAt).toLocaleString("en-IN")}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4"><ErrorAlert>{error}</ErrorAlert></div>

      {message && (
        <p className="mt-4 text-sm font-medium text-success">{message}</p>
      )}

      {!isSuspended && (
        <div className="mt-5">
          <FormField label="Reason (shown to the business)" htmlFor="suspend-reason" hint="The owner sees this on the login screen. Leave blank for a generic message.">
            <Textarea id="suspend-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="e.g. Payment overdue - contact support to restore" />
          </FormField>

          <Button type="button" variant="destructive" className="mt-4" disabled={working} onClick={() => setConfirm("suspended")}>
            <ShieldOff className="h-4 w-4" />
            {working ? "Working..." : "Suspend access"}
          </Button>
        </div>
      )}

      {isSuspended && (
        <Button type="button" className="mt-5" disabled={working} onClick={() => setConfirm("active")}>
          <ShieldCheck className="h-4 w-4" />
          {working ? "Working..." : "Restore access"}
        </Button>
      )}

      <ConfirmDialog
        open={confirm === "suspended"}
        title="Suspend this business?"
        message={
          <>
            <span className="font-semibold text-danger">{tenant?.name}</span>{" "}
            will immediately lose access everywhere - the owner and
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
