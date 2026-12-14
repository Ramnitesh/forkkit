"use client";

import { Check, Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Required } from "./settings-fields";
import { slugify } from "./helpers";

export function StoreLink({
  t,
  setBusinessField,
  setSlugAvailable,
  setSlugError,
  slugLocked,
  slugStatusLabel,
  setSlugLocked,
  slugInputRef,
  isBusy,
  slugAvailable,
  slugError,
  slugCheckSeqRef,
  setSlugChecking,
  slugChecking,
}) {
  return (
    <div className="md:col-span-2">
      <Label
        htmlFor="settings-storefront-slug"
        className="mb-1.5 block"
      >
        Your business link <Required />
      </Label>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-xs text-muted-foreground">
            Update with a unique name, e.g. your-business.indocia.in
          </span>

          {!t.slug && slugify(t.name).length >= 3 && (
            <button
              type="button"
              onClick={() => {
                setBusinessField("slug", slugify(t.name));
                setSlugAvailable(null);
                setSlugError("");
              }}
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
                https://{t.slug}.indocia.in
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
              id="settings-storefront-slug"
              className="w-full"
              placeholder="your-business"
              value={t.slug || ""}
              maxLength={40}
              disabled={isBusy}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
              aria-invalid={slugAvailable === false}
              aria-describedby={
                slugAvailable === false && slugError
                  ? "settings-storefront-slug-preview settings-storefront-slug-help"
                  : "settings-storefront-slug-preview"
              }
              onChange={(e) => {
                const value = slugify(e.target.value);
                slugCheckSeqRef.current += 1;
                setSlugChecking(false);
                setBusinessField("slug", value);
                setSlugAvailable(null);
                setSlugError("");
              }}
            />

            <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
              <p
                id="settings-storefront-slug-preview"
                className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
              >
                Preview:{" "}
                <span className="font-medium text-foreground">
                  https://{t.slug || "your-business"}.indocia.in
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
                disabled={
                  isBusy || slugChecking || slugAvailable !== true
                }
                onClick={() => setSlugLocked(true)}
              >
                Done
              </Button>
            </div>

            {slugAvailable === false && slugError && (
              <p
                id="settings-storefront-slug-help"
                className="text-xs text-red-600"
                role="alert"
              >
                {slugError}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
