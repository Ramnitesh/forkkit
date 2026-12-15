"use client";

import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Required } from "./settings-fields";

export function BusinessLogo({ t, isBusy, uploading, uploadImage }) {
  return (
    <div className="md:col-span-2">
      <Label>
        Business logo
        <Required />
      </Label>

      <div className="mt-2 flex flex-col gap-4 rounded-xl border bg-muted p-4 sm:flex-row">
        <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-card">
          {t.logo ? (
            <img
              src={t.logo}
              alt="Business logo"
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-xs text-muted-foreground">
              No logo
            </span>
          )}
        </div>

        <div className="flex-1 space-y-3">
          <Input
            type="file"
            accept="image/*"
            disabled={isBusy || uploading === "logo"}
            onChange={(e) => uploadImage(e, "logo")}
          />

          {uploading === "logo" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading logo...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
