"use client";

import { useEffect, useMemo, useState } from "react";

import Modal from "./Modal";
import { platformApi } from "./platformApi";

export default function ChangeSubscriptionModal({
  subscription,
  plans,
  onClose,
  onRefresh,
}) {
  const [planId, setPlanId] = useState(subscription?.planId || "");

  const [reference, setReference] = useState("");

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  useEffect(() => {
    setPlanId(subscription?.planId || "");
    setReference("");
  }, [subscription]);

  const availablePlans = useMemo(() => {
    return Array.isArray(plans) ? plans : [];
  }, [plans]);

  const selectedPlan = useMemo(
    () => availablePlans.find((plan) => plan.id === planId) || null,
    [availablePlans, planId],
  );

  const isPaidPlan = Number(selectedPlan?.price || 0) > 0;

  const isUnchanged = Boolean(planId) && planId === subscription?.planId;

  async function save() {
    try {
      setSaving(true);
      setError("");

      if (!planId) {
        throw new Error("Please select a subscription plan.");
      }

      if (isPaidPlan && !reference.trim()) {
        throw new Error("A payment reference is required for a paid plan.");
      }

      await platformApi("change-subscription", {
        method: "PUT",
        body: {
          tenantId: subscription.tenantId,
          planId,
          reference: reference.trim() || null,
        },
      });

      await onRefresh?.();

      onClose();
    } catch (err) {
      console.error("Change subscription error:", err);

      setError(err?.message || "Unable to change subscription.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose}>
      <h2 className="text-xl font-bold text-slate-900">Change Subscription</h2>

      <p className="text-sm text-slate-500 mt-1">
        {subscription?.tenantName || "Store"}
      </p>

      {error && (
        <div className="mt-5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="mt-6">
        <label
          htmlFor="subscription-plan"
          className="text-sm font-medium text-slate-700"
        >
          Subscription Plan
        </label>

        <select
          id="subscription-plan"
          value={planId}
          onChange={(event) => setPlanId(event.target.value)}
          disabled={saving}
          className="mt-2 w-full h-11 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
        >
          <option value="">Select a plan</option>

          {availablePlans.map((plan) => (
            <option key={plan.id} value={plan.id} disabled={!plan.active}>
              {plan.name} - ₹{Number(plan.price || 0).toLocaleString("en-IN")}
              {!plan.active ? " - Inactive" : ""}
            </option>
          ))}
        </select>
      </div>

      {isPaidPlan && (
        <div className="mt-5">
          <label
            htmlFor="subscription-reference"
            className="text-sm font-medium text-slate-700"
          >
            Payment reference
          </label>

          <input
            id="subscription-reference"
            type="text"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            disabled={saving}
            placeholder="UPI transaction ID / offline payment note"
            className="mt-2 w-full h-11 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
          />

          <p className="mt-1.5 text-xs text-slate-500">
            Required to assign a paid plan directly - recorded in the audit log.
          </p>
        </div>
      )}

      <div className="mt-7 flex justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="px-4 py-2.5 rounded-xl border text-sm font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={save}
          disabled={
            saving ||
            !planId ||
            isUnchanged ||
            (isPaidPlan && !reference.trim())
          }
          className="px-5 py-2.5 rounded-xl disabled:opacity-50 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {saving ? "Saving..." : "Change Plan"}
        </button>
      </div>
    </Modal>
  );
}
