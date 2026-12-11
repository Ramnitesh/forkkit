"use client";

import { useState } from "react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";

const EMPTY_GROUP = { name: "", description: "" };

export default function GroupDialog({ open, onClose, saving, onSubmit }) {
  const [form, setForm] = useState(EMPTY_GROUP);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit?.(form);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-md"
      title="New customer group"
      saveType="submit"
      formId="membership-group-form"
      saving={saving}
      saveLabel="Create group"
    >
      <AsyncSubmitForm
        id="membership-group-form"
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
            placeholder="Corporate / Family / Regulars"
            required
          />
        </div>
        <div>
          <Label>Description</Label>
          <Input
            value={form.description}
            onChange={(event) =>
              setForm({ ...form, description: event.target.value })
            }
            placeholder="Optional"
          />
        </div>
      </AsyncSubmitForm>
    </Modal>
  );
}
