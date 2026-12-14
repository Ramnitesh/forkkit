"use client";

import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Required } from "./settings-fields";

export function BusinessBanner({ t, isBusy, uploading, uploadImage, setBusinessField }) {
  return (
    <div className="md:col-span-2">
      <Label>
        Business banner
        <Required />
      </Label>

      <div className="mt-2 space-y-3 rounded-xl border bg-muted p-4">
        <div className="h-48 w-full overflow-hidden rounded-xl border bg-card">
          {t.banner ? (
            <img
              src={t.banner}
              alt="Business banner"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No banner
            </div>
          )}
        </div>

        <Input
          type="file"
          accept="image/*"
          disabled={isBusy || uploading === "banner"}
          onChange={(e) => uploadImage(e, "banner")}
        />

        <Input
          value={t.banner || ""}
          maxLength={250}
          disabled={isBusy}
          onChange={(e) => setBusinessField("banner", e.target.value)}
          placeholder="Paste business banner URL"
        />

        {uploading === "banner" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Uploading banner...
          </p>
        )}
      </div>
    </div>
  );
}
