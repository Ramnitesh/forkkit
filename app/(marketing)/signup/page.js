"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Store } from "lucide-react";
import { getIndustry } from "@/lib/business/industries";
import {
  CUSTOM_INDUSTRY_SLUG,
  getIndustrySetup,
  getIndustryTemplate,
  getDefaultIndustrySetup,
  isKnownIndustry,
} from "@/lib/business/industry-setup";
import { normalizePhone } from "@/lib/core/phone";
import { getCurrentLocation } from "@/lib/utils";
import SignupHeader from "@/components/signup/signup-header";
import StepBar from "@/components/signup/step-bar";
import BusinessStep from "@/components/signup/steps/business-step";
import StorefrontStep from "@/components/signup/steps/storefront-step";
import VerifyStep from "@/components/signup/steps/verify-step";
import SignupNavigation from "@/components/signup/signup-navigation";
import {
  FALLBACK_STYLE,
  GROUP_ICON,
  INITIAL_FORM,
  slugify,
} from "@/components/signup/constants";
import { usePhoneSignup } from "@/components/signup/hooks/use-phone-signup";
import { useReferral } from "@/components/signup/hooks/use-referral";
import { useSignupDraft } from "@/components/signup/hooks/use-signup-draft";
import { useSignupOtp } from "@/components/signup/hooks/use-signup-otp";
import { useSlugAvailability } from "@/components/signup/hooks/use-slug-availability";

/* Splits a "Step N of 3" label so the intro step (no industry) still reads
 * consistently with an industry-first signup. */
function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const industryFromUrl = searchParams.get("industry");

  const isKnownIndustryFromUrl = isKnownIndustry(industryFromUrl);

  const templateFromUrl = isKnownIndustryFromUrl
    ? getIndustryTemplate(industryFromUrl)
    : "";

  const isIndustrySignup = Boolean(templateFromUrl);

  /*
   * Partner referral: a /signup?ref=CODE link records the code in a
   * cookie that survives the multi-step form and the OTP round-trip, and
   * the code is echoed back in the signup payload. Purely additive -
   * with no ref, signup behaves exactly as before.
   */
  const referralCode = String(searchParams.get("ref") || "")
    .trim()
    .toUpperCase();

  const referralName = useReferral(referralCode);
  const [verifiedSignup, setVerifiedSignup] = useState(null);
  const isVerifiedFromLogin = searchParams.get("verified") === "1";

  const [step, setStep] = useState(isIndustrySignup ? 2 : 1);
  const {
    otpSent,
    setOtpSent,
    otp,
    setOtp,
    otpPhone,
    setOtpPhone,
    timeLeft,
    otpRefs,
    startOtpTimer,
    handleOtpChange,
    handleOtpKeyDown,
    handleOtpPaste,
  } = useSignupOtp();

  const [slugLocked, setSlugLocked] = useState(false);
  const [locating, setLocating] = useState(false);

  const slugInputRef = useRef(null);

  // Form state: industry + template + shared business details + setup answers.
  const [f, setF] = useState(() => {
    const base = {
      ...INITIAL_FORM,
    };

    if (isIndustrySignup) {
      base.template = templateFromUrl;
      base.industry = industryFromUrl;
      base.setup = getDefaultIndustrySetup(industryFromUrl);
    }

    return base;
  });

  const formRef = useRef(f);

  // ============================================================
  // KEEP FORM REF UPDATED
  // ============================================================

  useEffect(() => {
    formRef.current = f;
  }, [f]);

  const isHydrated = useSignupDraft({
    f,
    setF,
    formRef,
    step,
    setStep,
    setVerifiedSignup,
    industryFromUrl,
    isIndustrySignup,
    templateFromUrl,
    isVerifiedFromLogin,
  });

  const { slugChecking, slugAvailable, slugError, slugAvailableRef } =
    useSlugAvailability(f.slug, isHydrated);

  const { loading, resendingOtp, handlePhoneSignup, resendSignupOtp } =
    usePhoneSignup({
      formRef,
      slugAvailableRef,
      verifiedSignup,
      referralCode,
      router,
      otp,
      otpSent,
      setOtp,
      setOtpSent,
      setOtpPhone,
      startOtpTimer,
    });

  /*
   * The industry behind the current selection. Derived rather than stored
   * so picking a different industry on step 1 always refreshes the setup
   * questions, title and theme without a second source of truth.
   */
  const industryMeta = useMemo(() => {
    if (!f.industry || !isKnownIndustry(f.industry)) return null;

    const setup = getIndustrySetup(f.industry);

    /*
     * "Other" is not part of the public industry registry (it has no landing
     * page), so it falls back to a synthetic entry built from its setup
     * config instead of collapsing the step-2 heading, badge and theme.
     */
    const industry = getIndustry(f.industry) || {
      slug: CUSTOM_INDUSTRY_SLUG,
      label: "Other",
      icon: "✨",
      group: "other",
    };

    if (!setup || !industry) return null;

    return {
      ...industry,
      ...setup,
      template: getIndustryTemplate(f.industry),
    };
  }, [f.industry]);

  /*
   * The free-text business type captured for the "Other" industry. It is the
   * name the step-2 heading and tenant badge use in place of a curated
   * industry label, and Continue stays disabled until it is filled in.
   */
  const isCustomIndustry = f.industry === CUSTOM_INDUSTRY_SLUG;
  const customBusinessType = String(f.setup?.businessType || "").trim();

  const businessTypeName = isCustomIndustry
    ? customBusinessType
    : industryMeta?.label;

  const slugStatusLabel = slugChecking
    ? "Checking availability"
    : slugAvailable === true
      ? "This subdomain name is available"
      : slugError || undefined;

  /*
   * The only setup input still collected is `businessType` for the "Other"
   * industry. It is rendered by the shared `IndustrySetupFields` component,
   * which skips it once captured on step 1 but still shows it when signup
   * starts straight at step 2 via ?industry=other.
   */

  const businessNamePlaceholder = isCustomIndustry
    ? customBusinessType
      ? `e.g. Your ${customBusinessType}`
      : "e.g. My Business"
    : industryMeta
      ? `e.g. Your ${industryMeta.label}`
      : "e.g. Sweet Crumbs Bakery";

  const theme = industryMeta
    ? {
        color: industryMeta.color,
        tint: industryMeta.tint,
        icon: GROUP_ICON[industryMeta.group] || Store,
      }
    : FALLBACK_STYLE;

  // ============================================================
  // SET FIELD
  // ============================================================

  const set = (k, v) => {
    setF((prev) => ({ ...prev, [k]: v }));
  };

  /*
   * The shared industry picker owns the selection itself (groups, industries,
   * the free-text "Other" type) and hands back the next `{ industry, setup }`.
   * The template always follows the industry, exactly like on signup.
   */
  const applyIndustrySelection = ({ industry, setup }) => {
    setF((prev) => ({
      ...prev,
      industry: industry || null,
      template: industry ? getIndustryTemplate(industry) : "",
      setup: setup || {},
    }));
  };

  const applySetupAnswers = (setup) => {
    setF((prev) => ({
      ...prev,
      setup: setup || {},
    }));
  };

  // ============================================================
  // SLUG INPUT
  // ============================================================

  /* Actual availability checks are debounced in the effect below so typing
   * does not fire one request per keystroke. */
  const handleSlugChange = (value) => {
    const slug = slugify(value);

    setF((prev) => (prev.slug === slug ? prev : { ...prev, slug }));
  };

  // ============================================================
  // USE CURRENT LOCATION FOR OUTLET ADDRESS
  // ============================================================

  const handleUseCurrentLocation = async () => {
    if (locating) return;

    setLocating(true);

    try {
      const location = await getCurrentLocation();

      /* Nominatim's full display name can be very long. Keep the most
       * specific parts that fit the field limit instead of cutting a word
       * in half. */
      let shortAddress = "";

      for (const part of String(location.address || "")
        .split(",")
        .map((piece) => piece.trim())
        .filter(Boolean)) {
        const next = shortAddress ? `${shortAddress}, ${part}` : part;

        if (next.length > 150) break;

        shortAddress = next;
      }

      if (!shortAddress) {
        toast.error("Could not find your address. Please enter it manually.");
        return;
      }

      setF((prev) => ({
        ...prev,
        address: shortAddress,
        location: {
          latitude: location.latitude,
          longitude: location.longitude,
          address: shortAddress,
        },
      }));
      toast.success("Address filled from your current location");
    } catch {
      // getCurrentLocation already shows a specific error toast.
    } finally {
      setLocating(false);
    }
  };

  // ============================================================
  // PHONE OTP BUTTON ENABLE CONDITION
  // ============================================================

  const canPhoneSignup =
    f.ownerName.trim().length > 0 &&
    Boolean(normalizePhone(f.phone)) &&
    !loading &&
    !resendingOtp;

  // ============================================================
  // NEXT VALIDATION
  // ============================================================

  const canNext = () => {
    const needsCustomType = isCustomIndustry && customBusinessType.length < 2;

    if (step === 1) {
      return (
        Boolean(f.industry) &&
        !needsCustomType &&
        (!verifiedSignup || f.ownerName.trim().length > 0)
      );
    }

    if (step === 2) {
      return (
        f.businessName.trim().length > 1 &&
        f.slug.trim().length >= 3 &&
        slugAvailable === true &&
        !slugChecking &&
        Boolean(normalizePhone(f.whatsappNumber)) &&
        !needsCustomType
      );
    }

    if (step === 3) {
      return f.ownerName.trim().length > 0;
    }

    return true;
  };

  return (
    <>
      <div className="min-h-screen bg-gradient-to-br from-primary/5 via-white to-primary/5 px-3 py-4 sm:p-6">
        <div className="mx-auto w-full max-w-2xl py-4 sm:py-8">
          <SignupHeader
            router={router}
            step={step}
            verifiedSignup={verifiedSignup}
            referralName={referralName}
          />

          {/* CLICKABLE STEP BAR */}

          <StepBar
            step={step}
            setStep={setStep}
            loading={loading}
            canNext={canNext}
            verifiedSignup={verifiedSignup}
          />

          {/* CARD */}

          <Card className="w-full p-4 sm:p-6">
            <AnimatePresence mode="wait">
              {/* STEP 1 - INDUSTRY PICKER */}

              {step === 1 && (
                <motion.div
                  key="1"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <BusinessStep
                    f={f}
                    set={set}
                    verifiedSignup={verifiedSignup}
                    applyIndustrySelection={applyIndustrySelection}
                  />
                </motion.div>
              )}

              {/* STEP 2 - BUSINESS DETAILS + INDUSTRY SETUP */}

              {step === 2 && (
                <motion.div
                  key="2"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <StorefrontStep
                    f={f}
                    set={set}
                    setF={setF}
                    setStep={setStep}
                    industryMeta={industryMeta}
                    businessTypeName={businessTypeName}
                    theme={theme}
                    businessNamePlaceholder={businessNamePlaceholder}
                    isIndustrySignup={isIndustrySignup}
                    applySetupAnswers={applySetupAnswers}
                    locating={locating}
                    handleUseCurrentLocation={handleUseCurrentLocation}
                    handleSlugChange={handleSlugChange}
                    slugLocked={slugLocked}
                    setSlugLocked={setSlugLocked}
                    slugInputRef={slugInputRef}
                    slugChecking={slugChecking}
                    slugAvailable={slugAvailable}
                    slugError={slugError}
                    slugStatusLabel={slugStatusLabel}
                  />
                </motion.div>
              )}

              {/* STEP 3 - OWNER + OTP */}

              {step === 3 && (
                <motion.div
                  key="3"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <VerifyStep
                    f={f}
                    set={set}
                    verifiedSignup={verifiedSignup}
                    otpSent={otpSent}
                    setOtpSent={setOtpSent}
                    setOtp={setOtp}
                    otp={otp}
                    otpPhone={otpPhone}
                    timeLeft={timeLeft}
                    otpRefs={otpRefs}
                    loading={loading}
                    handlePhoneSignup={handlePhoneSignup}
                    handleOtpChange={handleOtpChange}
                    handleOtpKeyDown={handleOtpKeyDown}
                    handleOtpPaste={handleOtpPaste}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* NAVIGATION */}

            <SignupNavigation
              step={step}
              setStep={setStep}
              loading={loading}
              resendingOtp={resendingOtp}
              canNext={canNext}
              canPhoneSignup={canPhoneSignup}
              verifiedSignup={verifiedSignup}
              handlePhoneSignup={handlePhoneSignup}
              resendSignupOtp={resendSignupOtp}
              otpSent={otpSent}
              setOtpSent={setOtpSent}
              setOtp={setOtp}
              f={f}
            />
          </Card>

          {/* LOGIN */}

          <p className="mt-4 text-xs text-muted-foreground text-center">
            Already have an account?{" "}
            <Link href="/business/login" className="underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
