"use client";

import { Store } from "lucide-react";
import { Label } from "@/components/ui/label";
import { getIndustry } from "@/lib/business/industries";
import { getTemplateLabel } from "@/lib/storefront/templates";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Required } from "./settings-fields";
import { BusinessAddress } from "./business-address";
import { BusinessLogo } from "./business-logo";
import { BusinessBanner } from "./business-banner";

export function BusinessTab({
  canSaveBusiness,
  renderBusinessActions,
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
  uploading,
  uploadImage,
}) {
  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Business information</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Information your customers will see on your storefront.
          </p>
        </div>

        {canSaveBusiness && renderBusinessActions()}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* BUSINESS TYPE (read-only) */}

        <div className="md:col-span-2">
          <Label>Business type</Label>

          <div className="mt-1.5 flex items-center gap-2 rounded-lg border bg-muted px-3 py-2.5 text-sm font-medium text-foreground">
            <Store className="h-4 w-4 text-muted-foreground" />
            {t?.industrySetup?.businessType ||
              getIndustry(t?.industry)?.label ||
              getTemplateLabel(t?.template)}
          </div>

          <p className="mt-1 text-xs text-muted-foreground">
            This is set when your store is created. Contact the platform
            team to change it.
          </p>
        </div>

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

          <p className="mt-1 text-xs text-muted-foreground">
            Include the country calling code for this contact.
          </p>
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

          <p className="mt-1 text-xs text-muted-foreground">
            Customer-facing business phone.
          </p>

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
            Business phone is same as WhatsApp number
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

          <p className="mt-1 text-xs text-muted-foreground">
            Customer-facing email. This is separate from your login email.
          </p>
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

        {/* ================================================= */}
        {/* LOGO */}
        {/* ================================================= */}

        <BusinessLogo
          t={t}
          isBusy={isBusy}
          uploading={uploading}
          uploadImage={uploadImage}
          setBusinessField={setBusinessField}
        />

        {/* ================================================= */}
        {/* BANNER */}
        {/* ================================================= */}

        <BusinessBanner
          t={t}
          isBusy={isBusy}
          uploading={uploading}
          uploadImage={uploadImage}
          setBusinessField={setBusinessField}
        />
      </div>
    </div>
  );
}
