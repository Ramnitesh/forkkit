"use client";

import { useState } from "react";

import Modal from "./Modal";
import { platformApi } from "./platformApi";

/**
 * Edit one feature's admin-owned fields: label, description, icon and
 * annual price. Availability is deliberately not here - it lives on the
 * catalog card as a one-click control so a kill switch never needs a
 * form submission to be obvious.
 */
export default function FeatureModal({ feature, onClose, onRefresh }) {
  const isNew = !feature;

  const [label, setLabel] = useState(feature?.label || "");
  const [description, setDescription] = useState(feature?.description || "");
  const [icon, setIcon] = useState(feature?.icon || "");
  const [yearlyPrice, setYearlyPrice] = useState(String(feature?.yearlyPrice ?? 0));
  const [sortOrder, setSortOrder] = useState(String(feature?.sortOrder ?? 0));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isBase = Boolean(feature?.isBase);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!label.trim()) {
      setError("Label is required.");
      return;
    }

    const price = Number(yearlyPrice);

    if (!Number.isFinite(price) || price < 0) {
      setError("Price must be zero or more.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      await platformApi("update-feature", {
        method: "PUT",
        body: {
          featureKey: feature.key,
          label: label.trim(),
          description: description.trim(),
          icon: icon.trim(),
          yearlyPrice: price,
          sortOrder: Number(sortOrder) || 0,
        },
      });

      await onRefresh?.();

      onClose?.();
    } catch (err) {
      console.error("Update feature error:", err);

      setError(err?.message || "Unable to update feature.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isNew ? "Add Feature" : feature.label}
            </h2>

            <p className="text-sm text-slate-500 mt-1">
              {isNew
                ? "Create a new feature for the marketplace."
                : `Key: ${feature.key}`}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Label
            </label>

            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-indigo-400"
              placeholder="e.g. Analytics"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Description
            </label>

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-indigo-400 resize-none"
              placeholder="What the tenant gets with this feature"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Annual price (₹)
              </label>

              <input
                type="number"
                min="0"
                step="1"
                value={yearlyPrice}
                onChange={(e) => setYearlyPrice(e.target.value)}
                disabled={isBase}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-indigo-400 disabled:bg-slate-50 disabled:text-slate-400"
              />

              {isBase && (
                <p className="mt-1.5 text-xs text-slate-400">
                  Base feature - always free and always on.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Sort order
              </label>

              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-indigo-400"
              />

              <p className="mt-1.5 text-xs text-slate-400">
                Lower shows first on the tenant&apos;s Features page.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Icon name
            </label>

            <input
              type="text"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-indigo-400"
              placeholder="lucide-react icon name, e.g. Boxes"
            />
          </div>
        </div>

        <div className="mt-7 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border text-sm font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 rounded-xl text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
