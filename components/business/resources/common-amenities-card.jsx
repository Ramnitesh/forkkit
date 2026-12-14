"use client";

/* The amenity list shared by every resource of a business. */

import { Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { normalizeResourceSettings } from "@/lib/bookings/resource-settings";

export function CommonAmenitiesCard({
  resourceSettings,
  savingCommon,
  commonAmenityDraft,
  setCommonAmenityDraft,
  addCommonAmenity,
  removeCommonAmenity,
  saveCommonAmenities,
}) {
  return (
    <Card className="p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>

          <div>
            <h2 className="text-sm font-bold">Common amenities</h2>
            <p className="mt-0.5 max-w-xl text-xs text-muted-foreground">
              Add facilities shared by every room or table, then switch them
              on to show them on all resources. Resource-specific amenities
              are still added while creating or editing a resource.
            </p>
          </div>
        </div>

        <label className="flex shrink-0 items-center gap-2 text-xs font-medium">
          <Switch
            checked={resourceSettings.applyCommonAmenities}
            disabled={savingCommon}
            onCheckedChange={(checked) =>
              saveCommonAmenities({ applyCommonAmenities: checked })
            }
          />
          Use for all resources
        </label>
      </div>

      <div className="mt-4 space-y-3">
        {resourceSettings.commonAmenities.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {resourceSettings.commonAmenities.map((amenity) => (
              <span
                key={amenity}
                className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
              >
                {amenity}
                <button
                  type="button"
                  disabled={savingCommon}
                  onClick={() => removeCommonAmenity(amenity)}
                  className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                  aria-label={`Remove ${amenity}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Free Wi-Fi / Air conditioning"
            value={commonAmenityDraft}
            disabled={savingCommon}
            onChange={(event) => setCommonAmenityDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCommonAmenity();
              }
            }}
          />

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!commonAmenityDraft.trim() || savingCommon}
              onClick={addCommonAmenity}
            >
              Add
            </Button>

            <Button
              type="button"
              variant="primary"
              disabled={
                savingCommon ||
                JSON.stringify(resourceSettings.commonAmenities) ===
                  JSON.stringify(
                    normalizeResourceSettings(null).commonAmenities,
                  ) &&
                  !resourceSettings.commonAmenities.length
              }
              onClick={() => saveCommonAmenities({})}
            >
              {savingCommon && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Save
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
