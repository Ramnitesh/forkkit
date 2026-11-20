"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";

import Modal from "./Modal";
import { platformApi } from "./platformApi";

export default function PlanModal({ plan, onClose, onRefresh }) {
  const editing = Boolean(plan);

  const [form, setForm] = useState({
    name: plan?.name || "",
    slug: plan?.slug || "",
    price: plan?.price ?? 0,
    durationDays: plan?.durationDays ?? 365,
    description: plan?.description || "",
    features: Array.isArray(plan?.features) ? plan.features : [],
    active: plan?.active ?? true,
  });

  const [featureInput, setFeatureInput] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setForm({
      name: plan?.name || "",
      slug: plan?.slug || "",
      price: plan?.price ?? 0,
      durationDays: plan?.durationDays ?? 365,
      description: plan?.description || "",
      features: Array.isArray(plan?.features) ? plan.features : [],
      active: plan?.active ?? true,
    });

    setFeatureInput("");
    setError("");
  }, [plan]);

  function updateField(key, value) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function addFeature() {
    const feature = featureInput.trim();

    if (!feature) return;

    if (form.features.includes(feature)) {
      setFeatureInput("");
      return;
    }

    setForm((previous) => ({
      ...previous,
      features: [...previous.features, feature],
    }));

    setFeatureInput("");
  }

  function removeFeature(index) {
    setForm((previous) => ({
      ...previous,
      features: previous.features.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function handleFeatureKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      addFeature();
    }
  }

  async function save() {
    try {
      setSaving(true);
      setError("");

      const name = form.name.trim();
      const slug = form.slug.trim();

      if (!name) {
        throw new Error("Plan name is required.");
      }

      if (!slug) {
        throw new Error("Plan slug is required.");
      }

      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        throw new Error(
          "Slug can contain lowercase letters, numbers and hyphens only.",
        );
      }

      const price = Number(form.price);
      const durationDays = Number(form.durationDays);

      if (!Number.isFinite(price) || price < 0) {
        throw new Error("Price must be a valid non-negative number.");
      }

      if (!Number.isInteger(durationDays) || durationDays < 0) {
        throw new Error(
          "Duration must be a valid non-negative number of days.",
        );
      }

      const payload = {
        ...(editing
          ? {
              action: "update-plan",
              planId: plan.id,
            }
          : {
              action: "create-plan",
            }),

        name,
        slug,
        price,
        durationDays,
        description: form.description.trim(),
        features: form.features
          .map((feature) => String(feature).trim())
          .filter(Boolean),
        active: Boolean(form.active),
      };

      await platformApi(editing ? "update-plan" : "create-plan", {
        method: editing ? "PUT" : "POST",
        body: payload,
      });

      await onRefresh?.();

      onClose();
    } catch (err) {
      console.error("Plan save error:", err);

      setError(err?.message || "Failed to save plan.");
    } finally {
      setSaving(false);
    }
  }

  const isFreePlan = plan?.id === "plan_free" || plan?.slug === "free";

  return (
    <Modal onClose={saving ? undefined : onClose}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {editing ? "Edit Subscription Plan" : "Create Subscription Plan"}
          </h2>

          <p className="text-sm text-slate-500 mt-1">
            {editing
              ? "Update pricing, duration and features."
              : "Create a new plan for Indocia businesses."}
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

      <div className="mt-6 space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-slate-700">
              Plan name
            </label>

            <input
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="Pro"
              disabled={saving}
              className="mt-2 w-full h-11 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Slug</label>

            <input
              value={form.slug}
              onChange={(event) =>
                updateField(
                  "slug",
                  event.target.value
                    .toLowerCase()
                    .replace(/\s+/g, "-")
                    .replace(/[^a-z0-9-]/g, ""),
                )
              }
              placeholder="pro"
              disabled={saving || isFreePlan}
              className="mt-2 w-full h-11 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-slate-700">
              Price (₹)
            </label>

            <input
              type="number"
              min="0"
              step="1"
              value={form.price}
              onChange={(event) => updateField("price", event.target.value)}
              disabled={saving}
              className="mt-2 w-full h-11 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">
              Duration (days)
            </label>

            <input
              type="number"
              min="0"
              step="1"
              value={form.durationDays}
              onChange={(event) =>
                updateField("durationDays", event.target.value)
              }
              disabled={saving}
              placeholder="365"
              className="mt-2 w-full h-11 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />

            <p className="mt-1 text-xs text-slate-400">
              Use 0 for lifetime/no expiry.
            </p>
          </div>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">
            Description
          </label>

          <textarea
            value={form.description}
            onChange={(event) => updateField("description", event.target.value)}
            disabled={saving}
            rows={3}
            placeholder="Everything you need to run your online store."
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-none resize-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">Features</label>

          <div className="mt-2 flex gap-2">
            <input
              value={featureInput}
              onChange={(event) => setFeatureInput(event.target.value)}
              onKeyDown={handleFeatureKeyDown}
              disabled={saving}
              placeholder="e.g. Unlimited products"
              className="flex-1 h-11 rounded-xl border border-slate-200 px-3 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />

            <button
              type="button"
              onClick={addFeature}
              disabled={saving || !featureInput.trim()}
              className="px-4 rounded-xl bg-primary text-primary-foreground text-sm font-medium disabled:opacity-40"
            >
              Add
            </button>
          </div>

          {form.features.length > 0 && (
            <div className="mt-3 space-y-2">
              {form.features.map((feature, index) => (
                <div
                  key={`${feature}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
                >
                  <div className="flex items-center gap-2 text-sm text-slate-700">
                    <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />

                    <span>{feature}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeFeature(index)}
                    disabled={saving}
                    className="text-slate-400 hover:text-red-500 text-lg"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Plan availability
            </div>

            <div className="text-xs text-slate-500 mt-1">
              Inactive plans cannot be assigned to businesses.
            </div>
          </div>

          <button
            type="button"
            onClick={() => updateField("active", !form.active)}
            disabled={saving || isFreePlan}
            aria-label="Toggle plan availability"
            className={`relative h-6 w-11 rounded-full transition ${ form.active ? "bg-indigo-600" : "bg-slate-300" } disabled:opacity-50`}
          >
            <span
              className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${ form.active ? "left-6" : "left-1" }`}
            />
          </button>
        </div>
      </div>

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
          disabled={saving}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {saving
            ? editing
              ? "Saving..."
              : "Creating..."
            : editing
              ? "Save Changes"
              : "Create Plan"}
        </button>
      </div>
    </Modal>
  );
}
