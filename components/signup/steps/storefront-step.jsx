"use client";

import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Loader2, LocateFixed, Pencil } from "lucide-react";
import { INDUSTRY_GROUPS } from "@/lib/business/industry-setup";
import { IndustrySetupFields } from "@/components/ui/industry-picker";
import SlugField from "../slug-field";

/* Step 2: name, link, WhatsApp number and address. */
export default function StorefrontStep({
  f,
  set,
  setF,
  setStep,
  industryMeta,
  businessTypeName,
  theme,
  businessNamePlaceholder,
  isIndustrySignup,
  applySetupAnswers,
  locating,
  handleUseCurrentLocation,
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
    <>
      <div className="mb-3">
        <h2 className="text-lg font-bold">
          {industryMeta && businessTypeName
            ? `About your ${businessTypeName}`
            : "Business details"}
        </h2>

        <p className="mt-0.5 text-xs text-muted-foreground">
          A few quick details to set up your storefront.
        </p>
      </div>

      <div className="space-y-3">
        {/* INDUSTRY BADGE - the whole badge is the "Change" action */}

        {industryMeta && (
          <button
            type="button"
            onClick={() => setStep(1)}
            className="group flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            style={{ borderColor: theme.color + "40" }}
            aria-label={`Change business type. Current: ${businessTypeName || industryMeta.label}`}
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base"
              style={{ backgroundColor: theme.color + "15" }}
              aria-hidden="true"
            >
              {industryMeta.icon}
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">
                {businessTypeName || industryMeta.label}
              </span>
              <span className="block text-xs capitalize text-muted-foreground">
                {INDUSTRY_GROUPS.find(
                  (g) => g.key === industryMeta.group,
                )?.label || "Industry"}
              </span>
            </span>

            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-primary">
              <Pencil className="h-3 w-3" />
              Change
            </span>
          </button>
        )}

        {/* BUSINESS NAME */}

        <div>
          <Label htmlFor="signup-business-name">
            Business name *
          </Label>

          <Input
            id="signup-business-name"
            autoComplete="organization"
            placeholder={businessNamePlaceholder}
            value={f.businessName}
            maxLength={50}
            onChange={(e) => set("businessName", e.target.value)}
          />
        </div>

        {/* TAGLINE */}

        <div>
          <Label htmlFor="signup-tagline">Tagline (optional)</Label>

          <Input
            id="signup-tagline"
            placeholder="Handcrafted with love"
            value={f.tagline}
            maxLength={250}
            onChange={(e) => set("tagline", e.target.value)}
          />
        </div>

        {/* STOREFRONT LINK - title + hint on one line, URL + status on one line */}

          <SlugField
            f={f}
            handleSlugChange={handleSlugChange}
            slugLocked={slugLocked}
            setSlugLocked={setSlugLocked}
            slugInputRef={slugInputRef}
            slugChecking={slugChecking}
            slugAvailable={slugAvailable}
            slugError={slugError}
            slugStatusLabel={slugStatusLabel}
          />

        {/* WHATSAPP */}

        <div>
          <Label>
            WhatsApp number *{" "}
            <span className="text-xs text-muted-foreground">
              (digits only)
            </span>
          </Label>

          <PhoneInput
            value={f.whatsappNumber}
            onChange={(value) => set("whatsappNumber", value)}
          />
        </div>

        {/* ADDRESS */}

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <Label htmlFor="signup-address">
              Outlet address (optional)
            </Label>

            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={locating}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-60"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" />
              )}
              {locating ? "Locating..." : "Use current location"}
            </button>
          </div>

          <Input
            id="signup-address"
            autoComplete="street-address"
            placeholder="Street, City"
            value={f.address}
            maxLength={150}
            onChange={(e) =>
              setF((prev) => ({
                ...prev,
                address: e.target.value,
                /* Keep the pin, but reflect any text correction. */
                location: prev.location
                  ? { ...prev.location, address: e.target.value }
                  : null,
              }))
            }
          />
        </div>
      </div>

      {/* CUSTOM BUSINESS TYPE - the only setup field still collected */}

      <IndustrySetupFields
        industry={f.industry}
        setup={f.setup}
        onChange={applySetupAnswers}
        keepBusinessType={isIndustrySignup}
        className="mt-4"
      />

      {/* RECOMMENDED FEATURES - discovery hint, never auto-enabled */}

      {industryMeta?.recommendedFeatures?.length > 0 && (
        <p className="mt-3 text-[11px] text-muted-foreground">
          Commonly activated for{" "}
          {businessTypeName || industryMeta.label}:{" "}
          <span className="capitalize">
            {industryMeta.recommendedFeatures
              .map((key) =>
                String(key)
                  .replace(/([A-Z])/g, " $1")
                  .trim(),
              )
              .join(", ")}
          </span>
          . You can change this information later in Settings.
        </p>
      )}
    </>
  );
}
