"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Required } from "./settings-fields";

const COLORS = [
  { key: "primaryColor", label: "Primary color" },
  { key: "accentColor", label: "Accent color" },
];

export function BrandColors({ t, isBusy, setBusinessField }) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      {COLORS.map(({ key, label }) => (
        <div key={key}>
          <Label>
            {label}
            <Required />
          </Label>

          <div className="mt-1.5 flex gap-3">
            <Input
              type="color"
              value={t[key] || "#000000"}
              disabled={isBusy}
              onChange={(e) => setBusinessField(key, e.target.value)}
              className="h-10 w-14 cursor-pointer p-1"
            />

            <Input
              value={t[key] || "#000000"}
              maxLength={20}
              disabled={isBusy}
              onChange={(e) => setBusinessField(key, e.target.value)}
              className="flex-1"
            />
          </div>
        </div>
      ))}
    </div>
  );
}
