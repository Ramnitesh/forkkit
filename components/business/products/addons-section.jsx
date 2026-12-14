"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export function AddonsSection({ labels, f, updateAddon }) {
  return (
    <div className="border rounded-lg p-3">
      <Label className="text-sm">{labels.addonTitle}</Label>

      <div className="space-y-1.5 mt-2">
        {(f.addons || []).map((a, i) => (
          <div key={i} className="flex gap-2 items-center">
            <div className="flex-1 text-sm">{a.name}</div>

            <span className="text-xs text-muted-foreground">₹</span>

            <Input
              type="number"
              value={a.price}
              maxLength={5}
              onChange={(e) =>
                updateAddon(i, {
                  price: e.target.value,
                })
              }
              className="w-24 h-8 text-sm"
            />
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground mt-2">
        {labels.addonDescription}
      </p>
    </div>
  );
}
