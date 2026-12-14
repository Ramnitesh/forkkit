"use client";

import { useState, useRef } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useStoreOptions } from "@/components/business/settings/use-store-options";
import { createPaymentActions } from "@/components/business/settings/payment-actions";
import { createStatusWorkflowActions } from "@/components/business/settings/status-workflow-actions";
import { useStoreLocation } from "@/components/business/settings/use-store-location";
import { useSettingsLoading } from "@/components/business/settings/use-settings-loading";
import { createBusinessFieldActions } from "@/components/business/settings/business-field-actions";
import { useSlugCheck } from "@/components/business/settings/use-slug-check";
import { createImageUpload } from "@/components/business/settings/upload-image";
import { createSettingsValidation } from "@/components/business/settings/settings-validation";
import { createBusinessSave } from "@/components/business/settings/save-business";
import { createProfileActions } from "@/components/business/settings/profile-actions";
import { Button } from "@/components/ui/button";
import { SettingsTabs } from "@/components/business/settings/settings-tabs";
import { BusinessTab } from "@/components/business/settings/business-tab";
import { StoreTab } from "@/components/business/settings/store-tab";
import { PaymentsTab } from "@/components/business/settings/payments-tab";
import { StatusesTab } from "@/components/business/settings/statuses-tab";
import { ProfileTab } from "@/components/business/settings/profile-tab";
import { NotificationSoundsTab } from "@/components/business/settings/notification-sounds-tab";

export default function BusinessSettings() {
  const [t, setT] = useState(null);

  const [user, setUser] = useState(null);

  const [savedTenant, setSavedTenant] = useState(null);

  const [savedUser, setSavedUser] = useState(null);

  const initialTabRef = useRef(null);

  const [uploading, setUploading] = useState(null);

  const [savingBusiness, setSavingBusiness] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);

  const [slugChecking, setSlugChecking] = useState(false);

  const [slugAvailable, setSlugAvailable] = useState(null);

  const [slugError, setSlugError] = useState("");

  const [slugLocked, setSlugLocked] = useState(true);

  const [savedSlug, setSavedSlug] = useState("");

  const slugCheckSeqRef = useRef(0);

  const slugInputRef = useRef(null);

  const checkStorefrontSlugRef = useRef(null);

  const [activeTab, setActiveTab] = useState("business");

  /* OTP-backed mobile change in the Profile tab. The normal profile save no
   * longer writes `phone`; it can only be changed through this flow. */
  const [phoneChangeOpen, setPhoneChangeOpen] = useState(false);

  const [phoneDraft, setPhoneDraft] = useState("");

  const [phoneOtpSent, setPhoneOtpSent] = useState(false);

  const [phoneOtp, setPhoneOtp] = useState("");

  const [phoneOtpSeconds, setPhoneOtpSeconds] = useState(0);

  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);

  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);

  /* Capturing the store pinpoint for the delivery radius. */
  const [locatingStore, setLocatingStore] = useState(false);

  /* Raw text for the optional serviceable-PIN-code list, so commas survive. */
  const [deliveryPincodeDraft, setDeliveryPincodeDraft] = useState("");

  /* Compact collapsible areas on the Payments tab. */
  const [paymentsAdvancedOpen, setPaymentsAdvancedOpen] = useState(false);

  const [invoiceMessageOpen, setInvoiceMessageOpen] = useState(false);

  const [orderTypesOpen, setOrderTypesOpen] = useState(true);

  const [productConfigurationOpen, setProductConfigurationOpen] =
    useState(true);

  const [weeklyHoursOpen, setWeeklyHoursOpen] = useState(true);

  // Weekday currently selected in the compact hours tab bar.
  const [activeDay, setActiveDay] = useState("monday");

  /*
   * Times a day had before it was switched to 24 hours, kept only in the
   * browser so turning the toggle back off restores what was there rather
   * than leaving an empty (and unsavable) shift.
   */
  const [hoursBeforeAllDay, setHoursBeforeAllDay] = useState({});

  /*
   * Label drafts for the Statuses tab. The resolver restores a canonical
   * label for an empty or whitespace-only value, which makes it impossible
   * to clear a field and type a new one. Keep the raw keystrokes locally
   * while editing and let the resolver take over again on blur / save.
   */
  const [statusLabelDrafts, setStatusLabelDrafts] = useState({});

  // =========================================================
  // BUSINESS SETTER
  // =========================================================

  const setBusinessField = (key, value) => {
    setT((prev) => ({
      ...(prev || {}),
      [key]: value,
    }));
  };

  /* Save and Discard only become available once the loaded snapshot differs
   * from the current form state. */
  const isBusinessDirty = Boolean(
    t && savedTenant && JSON.stringify(t) !== JSON.stringify(savedTenant),
  );

  const isProfileDirty = Boolean(
    user && savedUser && JSON.stringify(user) !== JSON.stringify(savedUser),
  );

  /*
   * Each step takes what it needs from `form` and adds what it makes, so the
   * order here matters: React hooks and effects run in this sequence.
   */
  const form = {
    t,
    setT,
    user,
    setUser,
    savedTenant,
    setSavedTenant,
    setSavedUser,
    initialTabRef,
    uploading,
    setUploading,
    savingBusiness,
    setSavingBusiness,
    savingProfile,
    setSavingProfile,
    setSlugChecking,
    setSlugAvailable,
    setSlugError,
    setSlugLocked,
    savedSlug,
    setSavedSlug,
    slugCheckSeqRef,
    checkStorefrontSlugRef,
    activeTab,
    setActiveTab,
    setPhoneChangeOpen,
    phoneDraft,
    setPhoneDraft,
    phoneOtpSent,
    setPhoneOtpSent,
    phoneOtp,
    setPhoneOtp,
    phoneOtpSeconds,
    setPhoneOtpSeconds,
    setSendingPhoneOtp,
    setVerifyingPhoneOtp,
    setLocatingStore,
    setDeliveryPincodeDraft,
    activeDay,
    setActiveDay,
    hoursBeforeAllDay,
    setHoursBeforeAllDay,
    statusLabelDrafts,
    setStatusLabelDrafts,
    setBusinessField,
    isBusinessDirty,
    isProfileDirty,
  };
  Object.assign(form, useStoreOptions(form));
  Object.assign(form, createPaymentActions(form));
  Object.assign(form, createStatusWorkflowActions(form));
  Object.assign(form, useStoreLocation(form));
  useSettingsLoading(form);
  Object.assign(form, createBusinessFieldActions(form));
  Object.assign(form, useSlugCheck(form));
  Object.assign(form, createImageUpload(form));
  Object.assign(form, createSettingsValidation(form));
  Object.assign(form, createBusinessSave(form));
  Object.assign(form, createProfileActions(form));

  const {
    isStay,
    productLabel,
    posModeOptions,
    showPrepTime,
    statusConfig,
    selectedPosModes,
    statusOnPayment,
    paymentStatusOptions,
    savePosSettings,
    togglePosMode,
    setProductLabel,
    setStorefrontSetting,
    paymentSettings,
    upiReadyForPayment,
    upiIdMissing,
    upiIdInvalid,
    setCod,
    setUpi,
    setOnline,
    setInvoiceMessage,
    whatsappSettings,
    setEnquirySettings,
    setAfterOrderSettings,
    workflows,
    renameStep,
    statusLabelValue,
    updateStatusLabelDraft,
    clearStatusLabelDraft,
    setSteps,
    toggleStep,
    addStep,
    removeStep,
    resetWorkflow,
    returnSettings,
    setReturnSettings,
    deliverySettings,
    resolvedVerificationMode,
    setDeliverySettings,
    storeCoordinates,
    storeLocationAddress,
    storeLocationPickerOpen,
    setStoreLocationPickerOpen,
    addressLocationPickerOpen,
    setAddressLocationPickerOpen,
    setStoreSelectedLocation,
    setStoreAddress,
    setStoreCoordinates,
    captureStoreLocation,
    normalizedHours,
    stayTimes,
    samePhoneAndWhatsapp,
    updateDayHours,
    updateStayTime,
    setDayAllDay,
    applyHoursToAllDays,
    setSocialField,
    setUserField,
    uploadImage,
    saveBusiness,
    openPhoneChange,
    closePhoneChange,
    sendPhoneOtp,
    verifyPhoneOtp,
    saveProfile,
  } = form;

  // =========================================================
  // LOADING
  // =========================================================

  if (!t) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        {" "}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {" "}
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading settings...{" "}
        </div>{" "}
      </div>
    );
  }

  const isSaving = savingBusiness || savingProfile;

  const isBusy =
    isSaving || uploading !== null || sendingPhoneOtp || verifyingPhoneOtp;

  const slugStatusLabel = slugChecking
    ? "Checking availability"
    : slugAvailable === true
      ? "This subdomain name is available"
      : slugError || undefined;

  const discardBusiness = () => {
    if (isBusy || !savedTenant) return;

    setT(savedTenant);
    setSlugAvailable(null);
    toast.success("Changes discarded");
  };

  const discardProfile = () => {
    if (isBusy || !savedUser) return;

    setUser(savedUser);
    toast.success("Changes discarded");
  };

  /*
   * Tenant-wide settings (business, store, payments, statuses) are
   * owner-only. Managers and staff only get their own profile here.
   */
  const canManageBusiness = ["owner", "super_admin"].includes(
    String(user?.role || "").toLowerCase(),
  );

  const canSaveBusiness =
    canManageBusiness &&
    ["business", "store", "payments", "statuses"].includes(activeTab);

  /*
   * Discard sits to the left of Save. On desktop both sit in the tab title
   * row; on phones the fixed bottom bar reuses the same pair.
   */
  const renderBusinessActions = (mobile = false) => (
    <div
      className={`items-center gap-2 ${mobile ? "flex w-full" : "hidden shrink-0 sm:flex"}`}
    >
      <Button
        type="button"
        variant="secondary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[120px]"}
        disabled={!isBusinessDirty || isBusy}
        onClick={discardBusiness}
      >
        Discard
      </Button>

      <Button
        type="button"
        variant="primary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[180px]"}
        disabled={!isBusinessDirty || isBusy}
        onClick={saveBusiness}
      >
        {savingBusiness ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : uploading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Uploading...
          </>
        ) : (
          "Save business settings"
        )}
      </Button>
    </div>
  );

  const renderProfileActions = (mobile = false) => (
    <div
      className={`items-center gap-2 ${mobile ? "flex w-full" : "hidden shrink-0 sm:flex"}`}
    >
      <Button
        type="button"
        variant="secondary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[120px]"}
        disabled={!isProfileDirty || isBusy}
        onClick={discardProfile}
      >
        Discard
      </Button>

      <Button
        type="button"
        variant="primary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[120px]"}
        disabled={!isProfileDirty || isBusy}
        onClick={saveProfile}
      >
        {savingProfile ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : uploading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Uploading...
          </>
        ) : (
          "Save profile"
        )}
      </Button>
    </div>
  );

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="w-full pb-24 sm:pb-10">
      {/* ================================================= */}
      {/* HEADER */}
      {/* ================================================= */}

      {/* ================================================= */}
      {/* TABS */}
      {/* ================================================= */}

      <SettingsTabs
        canManageBusiness={canManageBusiness}
        isBusy={isBusy}
        setActiveTab={setActiveTab}
        activeTab={activeTab}
      />

      <div>
        {/* ================================================= */}
        {/* BUSINESS TAB */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "business" && (
          <BusinessTab
            canSaveBusiness={canSaveBusiness}
            renderBusinessActions={renderBusinessActions}
            t={t}
            isBusy={isBusy}
            setBusinessField={setBusinessField}
            samePhoneAndWhatsapp={samePhoneAndWhatsapp}
            setSocialField={setSocialField}
            locatingStore={locatingStore}
            captureStoreLocation={captureStoreLocation}
            setAddressLocationPickerOpen={setAddressLocationPickerOpen}
            setStoreAddress={setStoreAddress}
            storeCoordinates={storeCoordinates}
            addressLocationPickerOpen={addressLocationPickerOpen}
            setStoreCoordinates={setStoreCoordinates}
            uploading={uploading}
            uploadImage={uploadImage}
          />
        )}

        {/* ================================================= */}
        {/* STORE SETTINGS */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "store" && (
          <StoreTab
            canSaveBusiness={canSaveBusiness}
            renderBusinessActions={renderBusinessActions}
            t={t}
            isBusy={isBusy}
            setBusinessField={setBusinessField}
            posModeOptions={posModeOptions}
            isStay={isStay}
            setSlugAvailable={setSlugAvailable}
            setSlugError={setSlugError}
            slugLocked={slugLocked}
            slugStatusLabel={slugStatusLabel}
            setSlugLocked={setSlugLocked}
            slugInputRef={slugInputRef}
            slugAvailable={slugAvailable}
            slugError={slugError}
            slugCheckSeqRef={slugCheckSeqRef}
            setSlugChecking={setSlugChecking}
            slugChecking={slugChecking}
            orderTypesOpen={orderTypesOpen}
            setOrderTypesOpen={setOrderTypesOpen}
            showPrepTime={showPrepTime}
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
            stayTimes={stayTimes}
            updateStayTime={updateStayTime}
            weeklyHoursOpen={weeklyHoursOpen}
            setWeeklyHoursOpen={setWeeklyHoursOpen}
            normalizedHours={normalizedHours}
            activeDay={activeDay}
            setActiveDay={setActiveDay}
            updateDayHours={updateDayHours}
            applyHoursToAllDays={applyHoursToAllDays}
            setDayAllDay={setDayAllDay}
            productConfigurationOpen={productConfigurationOpen}
            setProductConfigurationOpen={setProductConfigurationOpen}
            setStorefrontSetting={setStorefrontSetting}
            productLabel={productLabel}
            setProductLabel={setProductLabel}
            returnSettings={returnSettings}
            setReturnSettings={setReturnSettings}
          />
        )}
        {/* ================================================= */}
        {/* PAYMENTS */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "payments" && (
          <PaymentsTab
            canSaveBusiness={canSaveBusiness}
            renderBusinessActions={renderBusinessActions}
            paymentSettings={paymentSettings}
            isBusy={isBusy}
            setCod={setCod}
            setUpi={setUpi}
            setOnline={setOnline}
            upiIdMissing={upiIdMissing}
            upiIdInvalid={upiIdInvalid}
            t={t}
            uploading={uploading}
            uploadImage={uploadImage}
            upiReadyForPayment={upiReadyForPayment}
            paymentsAdvancedOpen={paymentsAdvancedOpen}
            setPaymentsAdvancedOpen={setPaymentsAdvancedOpen}
            statusOnPayment={statusOnPayment}
            savePosSettings={savePosSettings}
            paymentStatusOptions={paymentStatusOptions}
            whatsappSettings={whatsappSettings}
            setEnquirySettings={setEnquirySettings}
            setAfterOrderSettings={setAfterOrderSettings}
            invoiceMessageOpen={invoiceMessageOpen}
            setInvoiceMessageOpen={setInvoiceMessageOpen}
            setInvoiceMessage={setInvoiceMessage}
          />
        )}

        {/* ================================================= */}
        {/* MY PROFILE */}
        {/* ================================================= */}

        {/* ================================================= */}
        {/* STATUSES */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "statuses" && (
          <StatusesTab
            canSaveBusiness={canSaveBusiness}
            renderBusinessActions={renderBusinessActions}
            workflows={workflows}
            isBusy={isBusy}
            addStep={addStep}
            resetWorkflow={resetWorkflow}
            statusConfig={statusConfig}
            setSteps={setSteps}
            statusLabelValue={statusLabelValue}
            updateStatusLabelDraft={updateStatusLabelDraft}
            renameStep={renameStep}
            clearStatusLabelDraft={clearStatusLabelDraft}
            toggleStep={toggleStep}
            removeStep={removeStep}
          />
        )}

        {activeTab === "alerts" && (
          <NotificationSoundsTab userId={user?.userId || user?.id} />
        )}

        {activeTab === "profile" && (
          <ProfileTab
            renderProfileActions={renderProfileActions}
            user={user}
            isBusy={isBusy}
            setUserField={setUserField}
            openPhoneChange={openPhoneChange}
            phoneChangeOpen={phoneChangeOpen}
            phoneOtpSent={phoneOtpSent}
            sendingPhoneOtp={sendingPhoneOtp}
            verifyingPhoneOtp={verifyingPhoneOtp}
            phoneDraft={phoneDraft}
            setPhoneDraft={setPhoneDraft}
            sendPhoneOtp={sendPhoneOtp}
            phoneOtp={phoneOtp}
            setPhoneOtp={setPhoneOtp}
            verifyPhoneOtp={verifyPhoneOtp}
            phoneOtpSeconds={phoneOtpSeconds}
            closePhoneChange={closePhoneChange}
          />
        )}
      </div>

      {canSaveBusiness && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] shadow-[0_-8px_24px_rgba(15,23,42,0.10)] backdrop-blur sm:hidden">
          {renderBusinessActions(true)}
        </div>
      )}

      {activeTab === "profile" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] shadow-[0_-8px_24px_rgba(15,23,42,0.10)] backdrop-blur sm:hidden">
          {renderProfileActions(true)}
        </div>
      )}
    </div>
  );
}
