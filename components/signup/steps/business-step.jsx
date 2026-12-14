"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import IndustryPicker from "@/components/ui/industry-picker";

/* Step 1: what kind of business this is. */
export default function BusinessStep({
  f,
  set,
  verifiedSignup,
  applyIndustrySelection,
}) {
  return (
    <>
      {verifiedSignup && (
        <div className="mb-6 space-y-2">
          <Label>Your name *</Label>
          <Input
            placeholder="Your name"
            value={f.ownerName}
            maxLength={20}
            onChange={(e) => set("ownerName", e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Your mobile number is already verified. Now choose the
            type of business you want to create.
          </p>
        </div>
      )}
      <IndustryPicker
        value={{ industry: f.industry, setup: f.setup }}
        onChange={applyIndustrySelection}
      />
    </>
  );
}
