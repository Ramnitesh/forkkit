"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import FormField from "@/components/common/form-field";
import { useTenantStore } from "@/lib/business/tenant-store";
import { jobTitleSuggestions } from "@/lib/business/team-job-titles";

/* The member's job title (stored as `responsibility`): pick a suggestion for this business or type your own. */
export default function JobTitleField({ id, value, onChange }) {
  const listId = useId();
  const template = useTenantStore((state) => state.tenant?.template);

  return (
    <FormField label="Job title (optional)" htmlFor={id}>
      <Input
        id={id}
        list={listId}
        placeholder="e.g. delivery man, chef - or type your own"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-10"
      />
      <datalist id={listId}>
        {jobTitleSuggestions(template).map((title) => (
          <option key={title} value={title} />
        ))}
      </datalist>
    </FormField>
  );
}
