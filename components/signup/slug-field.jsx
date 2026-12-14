"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, Loader2 } from "lucide-react";
import { slugify } from "./constants";

/* The business link: pick it, check it, lock it. */
export default function SlugField({
  f,
  handleSlugChange,
  slugLocked,
  setSlugLocked,
  slugInputRef,
  slugChecking,
  slugAvailable,
  slugError,
  slugStatusLabel,
}) {
  return (
    <div className="rounded-xl border p-3">
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <Label htmlFor="signup-slug">
          Create business link *
        </Label>

        <span className="text-xs text-muted-foreground">
          Pick a unique name, e.g. your-business.
        </span>

        {!f.slug && slugify(f.businessName).length >= 3 && (
          <button
            type="button"
            onClick={() => handleSlugChange(f.businessName)}
            className="ml-auto text-[11px] font-medium text-primary hover:underline"
          >
            Use business name
          </button>
        )}
      </div>

      {slugLocked ? (
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border bg-muted/40 px-3 py-2 text-sm font-medium">
            <span className="truncate">
              https://{f.slug}.indocia.in
            </span>

            <span
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-green-600"
              role="img"
              aria-label={slugStatusLabel}
            >
              <Check
                className="h-2.5 w-2.5 text-white"
                strokeWidth={3}
              />
            </span>
          </span>

          <button
            type="button"
            onClick={() => {
              setSlugLocked(false);
              requestAnimationFrame(() =>
                slugInputRef.current?.focus(),
              );
            }}
            className="shrink-0 text-[11px] font-medium text-primary hover:underline"
          >
            Edit
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <Input
            ref={slugInputRef}
            id="signup-slug"
            className="w-full"
            placeholder="your-business"
            value={f.slug}
            maxLength={40}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="url"
            aria-invalid={slugAvailable === false}
            aria-describedby={
              slugAvailable === false && slugError
                ? "signup-slug-preview signup-slug-help"
                : "signup-slug-preview"
            }
            onChange={(e) => handleSlugChange(e.target.value)}
          />

          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
            <p
              id="signup-slug-preview"
              className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
            >
              Preview:{" "}
              <span className="font-medium text-foreground">
                https://{f.slug || "your-business"}.indocia.in
              </span>
            </p>

            {(slugChecking || slugAvailable === true) && (
              <span
                aria-live="polite"
                aria-label={slugStatusLabel}
                title={slugStatusLabel}
                className="flex h-4 w-4 shrink-0 items-center justify-center"
              >
                {slugChecking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                ) : (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-green-600">
                    <Check
                      className="h-2.5 w-2.5 text-white"
                      strokeWidth={3}
                    />
                  </span>
                )}
              </span>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 shrink-0 px-2.5 text-xs"
              disabled={slugChecking || slugAvailable !== true}
              onClick={() => setSlugLocked(true)}
            >
              Done
            </Button>
          </div>

          {slugAvailable === false && slugError && (
            <p
              id="signup-slug-help"
              className="text-xs text-red-600"
              role="alert"
            >
              {slugError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
