"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCallback, useEffect, useState } from "react";
import { Ban, CheckCircle2, Gift, Lock, Sparkles, XCircle } from "lucide-react";

import ConfirmDialog from "@/components/ui/confirm-dialog";
import { platformApi } from "./platformApi";
import { trackSignupEvent, trackStoreEvent, trackTenantEvent, initTracking, getTrackingContext } from "./eventTracking";

/**
 * Per-tenant feature overrides - the admin-side twin of the tenant's
 * own Features page.
 *
 * A grant is how a payment becomes access, so it carries proof. The
 * inline form asks for the UTR and the amount actually collected; a
 * genuine no-cost grant is still possible but has to be ticked as a
 * comp and explained, which records it as a comp rather than a
 * payment. There is no silent zero-amount grant.
 *
 * Grants made here carry source='admin' and the tenant cannot switch
 * them off itself: the platform controls what it granted.
 */
export default function TenantFeatureGrid({ tenantId, onChanged }) {
  const [features, setFeatures] = useState([]);
  const [baseFeatureKey, setBaseFeatureKey] = useState("customerLogin");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [pending, setPending] = useState(null);
  const [working, setWorking] = useState(false);

  const [noteFor, setNoteFor] = useState(null);
  const [note, setNote] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [amount, setAmount] = useState("");
  const [isComp, setIsComp] = useState(false);
  const [formError, setFormError] = useState("");

  const [confirmRevoke, setConfirmRevoke] = useState(null);

  function openGrantForm(feature) {
    setNoteFor(feature.key);
    setNote("");
    setPaymentRef("");
    setAmount(String(feature.yearlyPrice ?? ""));
    setIsComp(false);
    setFormError("");
  }

  function closeGrantForm() {
    setNoteFor(null);
    setNote("");
    setPaymentRef("");
    setAmount("");
    setIsComp(false);
    setFormError("");
  }

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      // Initialize tracking context if not already done
      const context = getTrackingContext();
      if (!context.tenantId) {
        initTracking(tenantId);
      }

      const data = await platformApi("tenant-features", {
        query: { tenantId },
      });

      setFeatures(data.features || []);
      setBaseFeatureKey(data.baseFeatureKey || "customerLogin");

      // Track load event
      trackTenantEvent("features:load", { tenantId, featureCount: data.features?.length || 0 });
    } catch (err) {
      console.error("Tenant features load error:", err);

      setError(err?.message || "Unable to load features for this store.");

      trackTenantEvent("features:load:error", { tenantId, error: err?.message });
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  async function grant(feature) {
    /* Mirror the server rules so the admin gets an instant, specific
     * message instead of a round-trip refusal. The server re-checks
     * all of this regardless. */
    if (isComp) {
      if (!note.trim()) {
        setFormError("A comp needs a note explaining why.");
        return;
      }
    } else if (!paymentRef.trim()) {
      setFormError(
        "Enter the UPI / transaction reference, or tick 'No payment collected'.",
      );
      return;
    }

    setPending(feature.key);
    setWorking(true);
    setFormError("");

    try {
      // Track grant attempt before API call
      trackTenantEvent("feature:grant:attempt", {
        tenantId,
        featureKey: feature.key,
        isComp,
      });

      await platformApi("set-tenant-feature", {
        method: "PUT",
        body: {
          tenantId,
          featureKey: feature.key,
          operation: "activate",
          adminNote: noteFor === feature.key ? note.trim() || null : null,
          paymentRef: isComp ? null : paymentRef.trim(),
          amount: isComp ? 0 : amount.trim() === "" ? null : Number(amount),
          isComp,
        },
      });

      closeGrantForm();

      await load();
      await onChanged?.();

      // Track successful grant
      trackTenantEvent("feature:grant:success", {
        tenantId,
        featureKey: feature.key,
        isComp,
      });
    } catch (err) {
      console.error("Grant feature error:", err);

      setFormError(err?.message || "Unable to grant feature.");

      trackTenantEvent("feature:grant:error", {
        tenantId,
        featureKey: feature.key,
        error: err?.message,
      });
    } finally {
      setWorking(false);
      setPending(null);
    }
  }

  async function revoke(feature) {
    const key = feature.key;

    setConfirmRevoke(null);
    setPending(key);
    setWorking(true);

    try {
      // Track revoke attempt before API call
      trackTenantEvent("feature:revoke:attempt", {
        tenantId,
        featureKey: key,
      });

      await platformApi("set-tenant-feature", {
        method: "PUT",
        body: {
          tenantId,
          featureKey: key,
          operation: "deactivate",
        },
      });

      await load();
      await onChanged?.();

      // Track successful revoke
      trackTenantEvent("feature:revoke:success", {
        tenantId,
        featureKey: key,
      });
    } catch (err) {
      console.error("Revoke feature error:", err);

      setError(err?.message || "Unable to revoke feature.");

      trackTenantEvent("feature:revoke:error", {
        tenantId,
        featureKey: key,
        error: err?.message,
      });
    } finally {
      setWorking(false);
      setPending(null);
    }
  }

  if (loading) {
    return <div className="py-10 text-center text-sm text-muted-foreground">Loading features...</div>;
  }

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-xl border border-danger/20 bg-danger-surface px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <p className="text-sm text-muted-foreground mb-4">
        Switch a feature on for this store directly. Normally the business
        pays and you approve the request - use this when you have already
        collected the money yourself, and record the reference and amount.
      </p>

      <div className="space-y-2">
        {features.map((feature) => {
          const isActive = feature.state === "active";
          const isBase = feature.key === baseFeatureKey;
          const isStorefrontPro = feature.key === "storefrontPro";
          const isDisabledGlobally = feature.status === "disabled";
          const isAdminGrant = feature.activation?.source === "admin";
          const isBusy = working && pending === feature.key;

          return (
            <div
              key={feature.key}
              className={`rounded-xl border p-4 ${
                isActive
                  ? "border-success/20 bg-success-surface"
                  : isDisabledGlobally
                    ? "border-danger/20 bg-danger-surface"
                    : "border-border"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm text-foreground">
                      {feature.label}
                    </span>

                    {isBase && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                        <Lock className="h-3 w-3" />
                        Always on
                      </span>
                    )}

                    {isAdminGrant && isActive && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                        <Gift className="h-3 w-3" />
                        Granted by admin
                      </span>
                    )}

                    {isDisabledGlobally && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-red-100 text-danger font-medium">
                        <Ban className="h-3 w-3" />
                        Off platform-wide
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-muted-foreground mt-1">
                    {feature.isBase ? (
                      "Included with every business"
                    ) : isStorefrontPro ? (
                      <>
                        The paid base plan (Business / Growth) - normally
                        set via subscription payment approval; use Grant /
                        Revoke here for comps and adjustments.{" "}
                        <span className="whitespace-nowrap">
                          ₹
                          {Number(feature.yearlyPrice || 0).toLocaleString(
                            "en-IN",
                          )}{" "}
                          / year
                        </span>
                        {feature.activation?.expiresAt && (
                          <>
                            {" "}
                            · renews{" "}
                            {new Date(
                              feature.activation.expiresAt,
                            ).toLocaleDateString("en-IN")}
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        ₹
                        {Number(feature.yearlyPrice || 0).toLocaleString(
                          "en-IN",
                        )}{" "}
                        / year
                        {feature.activation?.expiresAt && (
                          <>
                            {" "}
                            · renews{" "}
                            {new Date(
                              feature.activation.expiresAt,
                            ).toLocaleDateString("en-IN")}
                          </>
                        )}
                      </>
                    )}
                  </div>

                  {isAdminGrant && feature.activation?.adminNote && (
                    <div className="mt-1.5 text-xs text-primary">
                      Note: {feature.activation.adminNote}
                    </div>
                  )}
                </div>

                {isBase ? (
                  <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
                ) : isActive ? (
                  <Button type="button" variant="outline" size="sm" className="shrink-0 text-warning" disabled={isBusy} onClick={() => setConfirmRevoke(feature)}>
                    <XCircle className="h-3.5 w-3.5" />
                    {isBusy ? "Working..." : "Revoke"}
                  </Button>
                ) : (
                  <Button type="button" variant="outline" size="sm" className="shrink-0 text-success" disabled={isBusy || isDisabledGlobally} onClick={() => openGrantForm(feature)}>
                    <Sparkles className="h-3.5 w-3.5" />
                    {isDisabledGlobally
                      ? "Disabled"
                      : noteFor === feature.key
                        ? isBusy
                          ? "Granting..."
                          : "Open"
                        : "Grant"}
                  </Button>
                )}
              </div>

              {noteFor === feature.key && (
                <div className="mt-3 pt-3 border-t border-border space-y-2">
                  {!isComp && (
                    <div className="flex flex-wrap gap-2">
                      <Input autoFocus value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="UPI UTR / transaction reference" aria-label="Transaction reference" className="min-w-[180px] flex-1" />

                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                          ₹
                        </span>

                        <Input type="number" min="0" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" aria-label="Amount" className="w-28 pl-7" />
                      </div>
                    </div>
                  )}

                  <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={isComp ? "Why is this free? (required for a comp)" : "Note (optional)"} aria-label="Note" />

                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={isComp}
                      onChange={(e) => setIsComp(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-border"
                    />
                    No payment collected (comp) - records ₹0 and requires a
                    note
                  </label>

                  {formError && (
                    <p className="text-xs font-medium text-danger">
                      {formError}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" disabled={isBusy} onClick={() => grant(feature)}>
                      {isBusy ? "Granting..." : isComp ? "Grant as comp" : "Confirm payment"}
                    </Button>

                    <Button type="button" variant="secondary" size="sm" onClick={closeGrantForm}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(confirmRevoke)}
        title="Revoke feature?"
        message={
          <>
            <span className="font-semibold">{confirmRevoke?.label}</span>{" "}
            will be switched off for this store immediately. The
            business loses access to it, but their data is kept and the
            feature can be granted again at any time.
          </>
        }
        confirmText={working ? "Revoking..." : "Revoke feature"}
        cancelText="Cancel"
        destructive
        onCancel={() => setConfirmRevoke(null)}
        onConfirm={() => revoke(confirmRevoke)}
      />
    </div>
  );
}
