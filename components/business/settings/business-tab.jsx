"use client";

import { Label } from "@/components/ui/label";
import { getIndustry } from "@/lib/business/industries";
import { getTemplateLabel } from "@/lib/storefront/templates";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Required } from "./settings-fields";
import { SettingsCard } from "./settings-card";
import { BusinessAddress } from "./business-address";

export function BusinessTab({
  t,
  isBusy,
  setBusinessField,
  samePhoneAndWhatsapp,
  setSocialField,
  locatingStore,
  captureStoreLocation,
  setAddressLocationPickerOpen,
  setStoreAddress,
  storeCoordinates,
  addressLocationPickerOpen,
  setStoreCoordinates,
}) {
  return (
    <div className="space-y-4">
      <SettingsCard
        title="About your business"
        description={
          t?.industrySetup?.businessType ||
          getIndustry(t?.industry)?.label ||
          getTemplateLabel(t?.template)
        }
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* BUSINESS NAME */}

        <div>
          <Label>
            Business name
            <Required />
          </Label>

          <Input
            value={t.name || ""}
            maxLength={50}
            disabled={isBusy}
            onChange={(e) => setBusinessField("name", e.target.value)}
            placeholder="Your business name"
            className="mt-1.5"
          />
        </div>

        {/* TAGLINE */}

        <div>
          <Label>Tagline</Label>

          <Input
            value={t.tagline || ""}
            maxLength={250}
            disabled={isBusy}
            onChange={(e) => setBusinessField("tagline", e.target.value)}
            placeholder="Fresh food, delivered with love"
            className="mt-1.5"
          />
        </div>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Contact and location"
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* WHATSAPP */}

        <div>
          <Label>
            WhatsApp number
            <Required />
          </Label>

          <PhoneInput
            disabled={isBusy}
            value={t.whatsappNumber || ""}
            onChange={(value) => {
              setBusinessField("whatsappNumber", value);

              if (samePhoneAndWhatsapp) {
                setBusinessField("phone", value);
              }
            }}
          />
        </div>

        {/* BUSINESS PHONE */}

        <div>
          <Label>
            Business phone
            <Required />
          </Label>

          <PhoneInput
            disabled={isBusy || samePhoneAndWhatsapp}
            value={t.phone || ""}
            onChange={(value) => setBusinessField("phone", value)}
          />

          <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={samePhoneAndWhatsapp}
              disabled={isBusy || !t.whatsappNumber}
              onChange={(event) => {
                if (event.target.checked) {
                  setBusinessField("phone", t.whatsappNumber);
                } else {
                  setBusinessField("phone", "");
                }
              }}
            />
            Same as WhatsApp number
          </label>
        </div>

        {/* BUSINESS EMAIL */}

        <div>
          <Label>Business email</Label>

          <Input
            type="email"
            value={t.businessEmail || ""}
            disabled={isBusy}
            onChange={(e) =>
              setBusinessField("businessEmail", e.target.value)
            }
            placeholder="business@example.com"
            className="mt-1.5"
          />
        </div>

        {/* ADDRESS */}

        <BusinessAddress
          isBusy={isBusy}
          locatingStore={locatingStore}
          captureStoreLocation={captureStoreLocation}
          setAddressLocationPickerOpen={setAddressLocationPickerOpen}
          t={t}
          setStoreAddress={setStoreAddress}
          storeCoordinates={storeCoordinates}
          addressLocationPickerOpen={addressLocationPickerOpen}
          setStoreCoordinates={setStoreCoordinates}
        />
        </div>
      </SettingsCard>

      <details className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-semibold">Social links (optional)</summary>
        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* INSTAGRAM */}

        <div>
          <Label>Instagram URL</Label>

          <Input
            value={t.socialLinks?.instagram || ""}
            maxLength={100}
            disabled={isBusy}
            onChange={(e) => setSocialField("instagram", e.target.value)}
            placeholder="https://instagram.com/yourshop"
            className="mt-1.5"
          />
        </div>

        {/* FACEBOOK */}

        <div>
          <Label>Facebook URL</Label>

          <Input
            value={t.socialLinks?.facebook || ""}
            maxLength={100}
            disabled={isBusy}
            onChange={(e) => setSocialField("facebook", e.target.value)}
            placeholder="https://facebook.com/yourshop"
            className="mt-1.5"
          />
        </div>
        </div>
      </details>
    </div>
  );
}
