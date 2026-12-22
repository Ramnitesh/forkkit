"use client";

import { BackLink } from "@/components/common/back-link";
import { useState, useRef } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { resolveDeliverySettings } from "@/lib/orders/delivery";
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
import { SECTION_DETAILS, SettingsNav } from "@/components/business/settings/settings-nav";
import { SettingsSaveBar } from "@/components/business/settings/settings-save-bar";
import { useLeaveWarning } from "@/components/business/settings/use-leave-warning";
import { BusinessTab } from "@/components/business/settings/business-tab";
import { LookSection } from "@/components/business/settings/look-section";
import { OrdersSection } from "@/components/business/settings/orders-section";
import { CheckoutSection } from "@/components/business/settings/checkout-section";
import { HoursSection } from "@/components/business/settings/hours-section";
import { PaymentsTab } from "@/components/business/settings/payments-tab";
import { TaxSection } from "@/components/business/settings/tax-section";
import { MessagesSection } from "@/components/business/settings/messages-section";
import { StatusesTab } from "@/components/business/settings/statuses-tab";
import { ProfileTab } from "@/components/business/settings/profile-tab";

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

  const [activeTab, setActiveTab] = useState("");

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

  /* The advanced payment setting on Cart & checkout is folded away. */
  const [paymentsAdvancedOpen, setPaymentsAdvancedOpen] = useState(false);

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

  const { saveBusiness, saveProfile } = form;

  useLeaveWarning(isBusinessDirty || isProfileDirty);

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
    setDeliveryPincodeDraft(
      resolveDeliverySettings(savedTenant).servicePincodes.join(", "),
    );
    setSlugAvailable(null);
    setSlugError("");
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

  /* Desktops show the first section until one is picked; phones the list. */
  const hiddenSections = form.showOrdersSection === false ? ["orders"] : [];
  const requestedSection = hiddenSections.includes(activeTab) ? "" : activeTab;
  const section =
    requestedSection || (canManageBusiness ? "business" : "profile");

  /* A step into a section gets a history entry, so Back returns to the list. */
  const openSection = (value) => {
    if (!activeTab) {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", value);
      window.history.pushState(null, "", `${url.pathname}${url.search}`);
    }

    setActiveTab(value);
    window.scrollTo({ top: 0 });
  };

  /* One bar for the business settings, one for the profile. */
  const businessPending = canManageBusiness && isBusinessDirty;
  const showProfileBar =
    isProfileDirty && (section === "profile" || !businessPending);

  const sectionProps = {
    ...form,
    isBusy,
    slugChecking,
    slugAvailable,
    slugError,
    slugLocked,
    slugStatusLabel,
    slugInputRef,
    locatingStore,
    deliveryPincodeDraft,
    phoneChangeOpen,
    sendingPhoneOtp,
    verifyingPhoneOtp,
    paymentsAdvancedOpen,
    setPaymentsAdvancedOpen,
    savedSlug,
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="w-full pb-40 sm:pb-28 lg:pb-10">
      <div
        className={
          canManageBusiness
            ? "lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-6"
            : ""
        }
      >
        {canManageBusiness && (
          <SettingsNav
            section={section}
            isBusy={isBusy}
            onSelect={openSection}
            hidden={hiddenSections}
            className={`lg:sticky lg:top-20 lg:block ${activeTab ? "hidden" : ""}`}
          />
        )}

        <div
          className={`min-w-0 ${canManageBusiness && !activeTab ? "hidden lg:block" : ""}`}
        >
          {canManageBusiness && (
            <BackLink onClick={() => setActiveTab("")} className="lg:hidden">
              All settings
            </BackLink>
          )}

          <div className="mb-4">
            <h2 className="text-lg font-semibold">
              {SECTION_DETAILS[section].label}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {SECTION_DETAILS[section].description}
            </p>
          </div>

          {canManageBusiness && section === "business" && (
            <BusinessTab {...sectionProps} />
          )}
          {canManageBusiness && section === "look" && (
            <LookSection {...sectionProps} />
          )}
          {canManageBusiness && section === "orders" && (
            <OrdersSection {...sectionProps} />
          )}
          {canManageBusiness && section === "checkout" && (
            <CheckoutSection {...sectionProps} />
          )}
          {canManageBusiness && section === "hours" && (
            <HoursSection {...sectionProps} />
          )}
          {canManageBusiness && section === "payments" && (
            <PaymentsTab {...sectionProps} />
          )}
          {canManageBusiness && section === "tax" && <TaxSection />}
          {canManageBusiness && section === "messages" && (
            <MessagesSection {...sectionProps} />
          )}
          {canManageBusiness && section === "statuses" && (
            <StatusesTab {...sectionProps} />
          )}
          {section === "profile" && <ProfileTab {...sectionProps} />}

          {showProfileBar ? (
            <SettingsSaveBar
              message="Unsaved profile changes"
              saveLabel="Save profile"
              saving={savingProfile}
              uploading={uploading !== null}
              disabled={isBusy}
              onSave={saveProfile}
              onDiscard={discardProfile}
            />
          ) : businessPending ? (
            <SettingsSaveBar
              message="Unsaved changes"
              saveLabel="Save settings"
              saving={savingBusiness}
              uploading={uploading !== null}
              disabled={isBusy}
              onSave={saveBusiness}
              onDiscard={discardBusiness}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
