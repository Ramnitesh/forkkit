"use client";

import ErrorAlert from "@/components/common/error-alert";
import FormField from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";

import Modal from "@/components/ui/modal";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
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
    event?.preventDefault();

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
    <Modal
      onClose={saving ? undefined : onClose}
      closeDisabled={saving}
      title={isNew ? "Add Feature" : feature.label}
      description={
        isNew
          ? "Create a new feature for the marketplace."
          : `Key: ${feature.key}`
      }
      onSave={() => handleSubmit()}
      requireChanges={!isNew}
      saving={saving}
      saveLabel="Save Changes"
    >
      <AsyncSubmitForm onSubmit={handleSubmit}>
        <ErrorAlert>{error}</ErrorAlert>

        <div className="space-y-4">
          <FormField label="Label" htmlFor="feature-label">
            <Input id="feature-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Analytics" />
          </FormField>

          <FormField label="Description" htmlFor="feature-description">
            <Textarea id="feature-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What the tenant gets with this feature" />
          </FormField>

          <div className="grid sm:grid-cols-2 gap-4">
            <FormField label="Annual price (₹)" htmlFor="feature-price" hint={isBase ? "Base feature - always free and always on." : undefined}>
              <Input id="feature-price" type="number" min="0" step="1" value={yearlyPrice} onChange={(e) => setYearlyPrice(e.target.value)} disabled={isBase} />
            </FormField>

            <FormField label="Sort order" htmlFor="feature-order" hint="Lower shows first on the tenant's Features page.">
              <Input id="feature-order" type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </FormField>
          </div>

          <FormField label="Icon name" htmlFor="feature-icon">
            <Input id="feature-icon" value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="lucide-react icon name, e.g. Boxes" />
          </FormField>
        </div>
      </AsyncSubmitForm>
    </Modal>
  );
}
