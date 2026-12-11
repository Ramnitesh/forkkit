"use client";

import { useState } from "react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { PhoneInput } from "@/components/ui/phone-input";

const EMPTY_CUSTOMER = { name: "", phone: "", email: "" };

/**
 * Walk-in customer capture. `onCreated(form)` must return the created
 * customer (or null on failure); the dialog closes itself on success.
 */
export default function AddCustomerDialog({ open, onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY_CUSTOMER);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      const customer = await onCreated(form);

      if (customer) {
        setForm(EMPTY_CUSTOMER);
        onClose?.();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-md"
      title="Add customer"
      description="Walk-in customers can be added manually."
      saveType="submit"
      formId="membership-customer-form"
      saving={saving}
      saveLabel="Add customer"
    >
      <AsyncSubmitForm
        id="membership-customer-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div>
          <Label>Name *</Label>
          <Input
            value={form.name}
            onChange={(event) =>
              setForm({ ...form, name: event.target.value })
            }
            placeholder="Customer name"
            required
          />
        </div>
        <div>
          <Label>Phone *</Label>
          <PhoneInput
            value={form.phone}
            onChange={(phone) => setForm({ ...form, phone })}
            required
          />
        </div>
      </AsyncSubmitForm>
    </Modal>
  );
}
