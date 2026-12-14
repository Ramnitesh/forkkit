"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AddonEditor({ f, setF, labels }) {
  /* =========================================================
     ADDON HELPERS
  ========================================================= */

  const addAddon = () =>
    setF({
      ...f,

      customAddons: [
        ...(f.customAddons || []),

        {
          name: "",
        },
      ],
    });

  const removeAddon = (i) =>
    setF({
      ...f,

      customAddons: f.customAddons.filter((_, idx) => idx !== i),
    });

  const updateAddon = (i, patch) =>
    setF({
      ...f,

      customAddons: f.customAddons.map((a, idx) =>
        idx === i
          ? {
              ...a,
              ...patch,
            }
          : a,
      ),
    });

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <Label className="text-sm">{labels.addonsLabel}</Label>

        <Button
          size="sm"
          variant="secondary"
          onClick={addAddon}
          className="h-7"
        >
          <Plus className="mr-1 h-3 w-3" />

          {labels.addonButton}
        </Button>
      </div>

      <div className="space-y-1.5">
        {(f.customAddons || []).map((a, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              placeholder={labels.addonPlaceholder}
              value={a.name}
              maxLength={30}
              onChange={(e) =>
                updateAddon(i, {
                  name: e.target.value,
                })
              }
              className="h-8 flex-1 text-sm"
            />

            <Button
              size="icon"
              variant="ghost"
              onClick={() => removeAddon(i)}
              className="h-7 w-7"
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        ))}

        {(f.customAddons || []).length === 0 && (
          <p className="text-xs italic text-muted-foreground">
            {labels.noAddons}
          </p>
        )}
      </div>
    </div>
  );
}
