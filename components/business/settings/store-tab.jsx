"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Required } from "./settings-fields";
import { StoreLink } from "./store-link";
import { StoreOrdering } from "./store-ordering";
import { ScheduleSetting } from "./schedule-setting";
import { requiresScheduling, supportsScheduling } from "@/lib/business/business-capabilities";
import { StoreStayTimes } from "./store-stay-times";
import { StoreWeeklyHours } from "./store-weekly-hours";
import { StoreProductConfiguration } from "./store-product-configuration";
import { StoreReturns } from "./store-returns";

export function StoreTab({
  canSaveBusiness,
  renderBusinessActions,
  t,
  isBusy,
  setBusinessField,
  posModeOptions,
  isStay,
  setSlugAvailable,
  setSlugError,
  slugLocked,
  slugStatusLabel,
  setSlugLocked,
  slugInputRef,
  slugAvailable,
  slugError,
  slugCheckSeqRef,
  setSlugChecking,
  slugChecking,
  orderTypesOpen,
  setOrderTypesOpen,
  showPrepTime,
  selectedPosModes,
  togglePosMode,
  deliverySettings,
  setDeliverySettings,
  resolvedVerificationMode,
  storeCoordinates,
  storeLocationAddress,
  locatingStore,
  captureStoreLocation,
  setStoreLocationPickerOpen,
  storeLocationPickerOpen,
  setStoreCoordinates,
  setStoreSelectedLocation,
  deliveryPincodeDraft,
  setDeliveryPincodeDraft,
  stayTimes,
  updateStayTime,
  weeklyHoursOpen,
  setWeeklyHoursOpen,
  normalizedHours,
  activeDay,
  setActiveDay,
  updateDayHours,
  applyHoursToAllDays,
  setDayAllDay,
  productConfigurationOpen,
  setProductConfigurationOpen,
  setStorefrontSetting,
  productLabel,
  setProductLabel,
  returnSettings,
  setReturnSettings,
}) {
  /* Appointments always need a time, so there is nothing to switch for them. */
  const offersScheduleSetting =
    supportsScheduling(t?.template) && !requiresScheduling(t?.template);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Store settings</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Configure your store timings, colors and ordering rules.
          </p>
        </div>

        {canSaveBusiness && renderBusinessActions()}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* STOREFRONT SLUG */}
        <StoreLink
          t={t}
          setBusinessField={setBusinessField}
          setSlugAvailable={setSlugAvailable}
          setSlugError={setSlugError}
          slugLocked={slugLocked}
          slugStatusLabel={slugStatusLabel}
          setSlugLocked={setSlugLocked}
          slugInputRef={slugInputRef}
          isBusy={isBusy}
          slugAvailable={slugAvailable}
          slugError={slugError}
          slugCheckSeqRef={slugCheckSeqRef}
          setSlugChecking={setSlugChecking}
          slugChecking={slugChecking}
        />
        {/* PRIMARY COLOR */}
        <div>
          <Label>
            Primary color
            <Required />
          </Label>

          <div className="mt-1.5 flex gap-3">
            <Input
              type="color"
              value={t.primaryColor || "#000000"}
              disabled={isBusy}
              onChange={(e) =>
                setBusinessField("primaryColor", e.target.value)
              }
              className="h-10 w-14 cursor-pointer p-1"
            />

            <Input
              value={t.primaryColor || "#000000"}
              maxLength={20}
              disabled={isBusy}
              onChange={(e) =>
                setBusinessField("primaryColor", e.target.value)
              }
              className="flex-1"
            />
          </div>
        </div>
        {/* ACCENT COLOR */}
        <div>
          <Label>
            Accent color
            <Required />
          </Label>

          <div className="mt-1.5 flex gap-3">
            <Input
              type="color"
              value={t.accentColor || "#000000"}
              disabled={isBusy}
              onChange={(e) =>
                setBusinessField("accentColor", e.target.value)
              }
              className="h-10 w-14 cursor-pointer p-1"
            />

            <Input
              value={t.accentColor || "#000000"}
              maxLength={20}
              disabled={isBusy}
              onChange={(e) =>
                setBusinessField("accentColor", e.target.value)
              }
              className="flex-1"
            />
          </div>
        </div>
        {posModeOptions.length > 0 && (
          <StoreOrdering
            orderTypesOpen={orderTypesOpen}
            setOrderTypesOpen={setOrderTypesOpen}
            showPrepTime={showPrepTime}
            t={t}
            isBusy={isBusy}
            setBusinessField={setBusinessField}
            posModeOptions={posModeOptions}
            selectedPosModes={selectedPosModes}
            togglePosMode={togglePosMode}
            deliverySettings={deliverySettings}
            setDeliverySettings={setDeliverySettings}
            resolvedVerificationMode={resolvedVerificationMode}
            storeCoordinates={storeCoordinates}
            storeLocationAddress={storeLocationAddress}
            locatingStore={locatingStore}
            captureStoreLocation={captureStoreLocation}
            setStoreLocationPickerOpen={setStoreLocationPickerOpen}
            storeLocationPickerOpen={storeLocationPickerOpen}
            setStoreCoordinates={setStoreCoordinates}
            setStoreSelectedLocation={setStoreSelectedLocation}
            deliveryPincodeDraft={deliveryPincodeDraft}
            setDeliveryPincodeDraft={setDeliveryPincodeDraft}
          />
        )}

        {/* A section of its own, apart from the order types. */}
        {offersScheduleSetting && (
          <ScheduleSetting
            t={t}
            isBusy={isBusy}
            setBusinessField={setBusinessField}
            className="mt-2 rounded-lg border border-border md:col-span-2"
          />
        )}

        {/* PROPERTY STAY TIMES */}
        {isStay && (
          <StoreStayTimes
            isBusy={isBusy}
            stayTimes={stayTimes}
            updateStayTime={updateStayTime}
          />
        )}

        {/* WEEKDAY HOURS */}
        <StoreWeeklyHours
          weeklyHoursOpen={weeklyHoursOpen}
          setWeeklyHoursOpen={setWeeklyHoursOpen}
          normalizedHours={normalizedHours}
          activeDay={activeDay}
          isBusy={isBusy}
          setActiveDay={setActiveDay}
          updateDayHours={updateDayHours}
          applyHoursToAllDays={applyHoursToAllDays}
          setDayAllDay={setDayAllDay}
        />

        {/* PRODUCT CONFIGURATION */}
        <StoreProductConfiguration
          productConfigurationOpen={productConfigurationOpen}
          setProductConfigurationOpen={setProductConfigurationOpen}
          t={t}
          isBusy={isBusy}
          setStorefrontSetting={setStorefrontSetting}
          productLabel={productLabel}
          setProductLabel={setProductLabel}
        />

        {/* RETURNS */}

        <StoreReturns
          returnSettings={returnSettings}
          isBusy={isBusy}
          setReturnSettings={setReturnSettings}
        />
      </div>
    </div>
  );
}
