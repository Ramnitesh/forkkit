"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Loader2,
  LocateFixed,
  Store,
  Sparkles,
  Pencil,
} from "lucide-react";
import { getIndustry } from "@/lib/industries";
import {
  INDUSTRY_GROUPS,
  CUSTOM_INDUSTRY_SLUG,
  getIndustrySetup,
  getIndustryTemplate,
  getDefaultIndustrySetup,
  isKnownIndustry,
} from "@/lib/industry-setup";
import IndustryPicker, {
  INDUSTRY_GROUP_ICONS,
  IndustrySetupFields,
} from "@/components/ui/industry-picker";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";
import { normalizePhone } from "@/lib/phone";
import {
  getFirstTouchAttribution,
  getVisitorId,
  sendVisitorEvent,
} from "@/lib/visitor-tracking";
import { getCurrentLocation } from "@/lib/utils";

const OTP_EXPIRY_SECONDS = 60;

const INITIAL_FORM = {
  template: "",
  industry: null,
  businessName: "",
  slug: "",
  tagline: "",
  ownerName: "",
  email: "",
  whatsappNumber: "",
  phone: "",
  address: "",
  /* Pinpoint from "Use current location". Kept for delivery tracking;
   * the customer only ever sees the readable address (and a map link). */
  location: null,
  setup: {},
};

const DRAFT_KEY = "indocia-signup-draft";
const STEP_KEY = "indocia-signup-step";

/* Group → icon, used for the theme preview. */
const GROUP_ICON = INDUSTRY_GROUP_ICONS;

const FALLBACK_STYLE = {
  color: "#ea580c",
  tint: "#fff7ed",
  icon: Store,
};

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

  const [referralName, setReferralName] = useState(null);
  const [verifiedSignup, setVerifiedSignup] = useState(null);
  const isVerifiedFromLogin = searchParams.get("verified") === "1";

  const [step, setStep] = useState(isIndustrySignup ? 2 : 1);
  const [loading, setLoading] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpPhone, setOtpPhone] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);

  const otpRefs = useRef([]);

  const [slugChecking, setSlugChecking] = useState(false);
  const [slugAvailable, setSlugAvailable] = useState(null);
  const [slugError, setSlugError] = useState("");
  const [slugLocked, setSlugLocked] = useState(false);
  const [locating, setLocating] = useState(false);

  const slugAvailableRef = useRef(null);
  const slugCheckSeqRef = useRef(0);
  const slugInputRef = useRef(null);
  const signupInFlightRef = useRef(false);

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

  const [isHydrated, setIsHydrated] = useState(false);

  /*
   * The industry behind the current selection. Derived rather than stored
   * so picking a different industry on step 1 always refreshes the setup
   * questions, title and theme without a second source of truth.
   */
  /*
   * Persist the referral code for the whole signup session and confirm it
   * resolves to an active partner so the page can say who referred them.
   * Failing silently is the point: an invalid code must not block signup.
   *
   * The cookie carries `CODE~issuedAt` so the server can enforce the
   * attribution window. Re-visiting with the same code keeps the original
   * click time instead of resetting the clock on every page load.
   */
  useEffect(() => {
    if (!referralCode) return undefined;

    const DAY_SECONDS = 60 * 60 * 24;

    const existing = document.cookie
      .split("; ")
      .find((part) => part.startsWith("indocia-ref="));

    const existingValue = existing ? existing.slice("indocia-ref=".length) : "";

    const [existingCode, existingStamp] = existingValue.split("~");

    const issuedAt =
      String(existingCode || "").toUpperCase() === referralCode &&
      Number(existingStamp) > 0
        ? Number(existingStamp)
        : Date.now();

    const writeCookie = (days) => {
      document.cookie = `indocia-ref=${referralCode}~${issuedAt}; path=/; max-age=${
        days * DAY_SECONDS
      }; samesite=lax`;
    };

    writeCookie(30);

    let cancelled = false;

    fetch(`/api/partner/referral?code=${encodeURIComponent(referralCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;

        if (data?.valid) {
          setReferralName(data.referrerName || "a partner");
        }

        const windowDays = Number(data?.attributionWindowDays);

        /* Honour a window longer than the 30-day default; a shorter
         * window is enforced server-side at bind time anyway. */
        if (Number.isFinite(windowDays) && windowDays > 30) {
          writeCookie(windowDays);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [referralCode]);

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
  // KEEP FORM REF UPDATED
  // ============================================================

  useEffect(() => {
    formRef.current = f;
  }, [f]);

  // ============================================================
  // SLUGIFY
  // ============================================================

  const slugify = (value) => {
    return String(value || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-+/g, "-")
      .slice(0, 40);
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

  const startOtpTimer = () => {
    setTimeLeft(OTP_EXPIRY_SECONDS);
  };

  useEffect(() => {
    if (!otpSent || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          clearInterval(timer);
          return 0;
        }

        return current - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [otpSent, timeLeft]);

  // ============================================================
  // OTP INPUT
  // ============================================================

  const handleOtpChange = (index, value) => {
    const digitsOnly = value.replace(/\D/g, "");

    if (!digitsOnly) {
      const digits = otp.split("");

      while (digits.length < 6) {
        digits.push("");
      }

      digits[index] = "";

      setOtp(digits.join("").slice(0, 6));
      return;
    }

    // Handle pasted/multi-digit input
    if (digitsOnly.length > 1) {
      const pasted = digitsOnly.slice(0, 6);

      setOtp(pasted);

      const focusIndex = Math.min(pasted.length, 5);

      setTimeout(() => {
        otpRefs.current[focusIndex]?.focus();
      }, 50);

      if (pasted.length === 6) {
        setTimeout(() => {
          document.getElementById("signup-phone-otp-form")?.requestSubmit();
        }, 150);
      }

      return;
    }

    const digit = digitsOnly.slice(-1);

    const digits = otp.split("");

    while (digits.length < 6) {
      digits.push("");
    }

    digits[index] = digit;

    const nextOtp = digits.join("").slice(0, 6);

    setOtp(nextOtp);

    // Move to next box
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }

    // Auto verify
    if (nextOtp.length === 6) {
      setTimeout(() => {
        document.getElementById("signup-phone-otp-form")?.requestSubmit();
      }, 150);
    }
  };

  // ============================================================
  // OTP KEYBOARD
  // ============================================================

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (!otp[index] && index > 0) {
        otpRefs.current[index - 1]?.focus();
      }
    }

    if (e.key === "ArrowLeft" && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }

    if (e.key === "ArrowRight" && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  // ============================================================
  // OTP PASTE
  // ============================================================

  const handleOtpPaste = (e) => {
    e.preventDefault();

    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    if (!pasted) return;

    setOtp(pasted);

    const focusIndex = Math.min(pasted.length, 5);

    setTimeout(() => {
      otpRefs.current[focusIndex]?.focus();
    }, 50);

    if (pasted.length === 6) {
      setTimeout(() => {
        document.getElementById("signup-phone-otp-form")?.requestSubmit();
      }, 150);
    }
  };

  // ============================================================
  // PHONE OTP SIGNUP
  // ============================================================

  const handlePhoneSignup = async () => {
    const currentForm = formRef.current;

    const cleanWhatsapp = normalizePhone(currentForm.whatsappNumber);
    const cleanPhone = normalizePhone(currentForm.phone);

    /* Drop-off follow-up needs the owner details the visitor typed before
     * abandoning. They are sent only on signup lifecycle events. */
    const trackSignup = (eventType, pagePath) =>
      sendVisitorEvent(eventType, {
        visitorId: getVisitorId(),
        pagePath,
        ...getFirstTouchAttribution(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
        ownerName: currentForm.ownerName.trim(),
        ownerPhone: cleanPhone,
      });

    if (!currentForm.ownerName.trim()) {
      toast.error("Please enter your name");
      return;
    }

    if (!cleanWhatsapp) {
      toast.error("Please enter a valid WhatsApp number");
      return;
    }

    if (!cleanPhone) {
      toast.error("Please enter a valid phone number");
      return;
    }

    if (!currentForm.businessName.trim()) {
      toast.error("Business name is required");
      return;
    }

    if (
      currentForm.industry === CUSTOM_INDUSTRY_SLUG &&
      String(currentForm.setup?.businessType || "").trim().length < 2
    ) {
      toast.error("Please enter your business type");
      return;
    }

    if (!currentForm.slug || currentForm.slug.length < 3) {
      toast.error("Please choose a valid business name");
      return;
    }

    // IMPORTANT: use ref, not stale state
    if (slugAvailableRef.current !== true) {
      toast.error("Please choose an available business name");
      return;
    }

    // Ignore extra clicks while the signup request is already running.
    if (signupInFlightRef.current) {
      return;
    }

    signupInFlightRef.current = true;
    setLoading(true);

    try {
      let accessToken = verifiedSignup?.accessToken || null;

      if (!accessToken && !otpSent) {
        trackSignup("signup_attempt", "/signup");
        await requestLoginOtp(cleanPhone, { requireUserExists: false });
        trackSignup("signup_otp_sent", "/signup/otp");
        setOtpSent(true);
        setOtpPhone(cleanPhone);
        setOtp("");
        startOtpTimer();
        toast.success("OTP sent to your phone");
        return;
      }

      if (!accessToken) {
        trackSignup("signup_verification_attempt", "/signup/verify");

        accessToken = await verifyLoginOtp(cleanPhone, otp);
      }

      const res = await fetch("/api/signup/phone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accessToken,
          pinSetupToken: verifiedSignup?.pinSetupToken || undefined,
          template: currentForm.template,
          industry: currentForm.industry || null,
          setup: currentForm.setup || {},
          businessName: currentForm.businessName,
          slug: currentForm.slug,
          tagline: currentForm.tagline,
          ownerName: currentForm.ownerName,
          whatsappNumber: cleanWhatsapp,
          phone: cleanPhone,
          address: currentForm.address,
          location: currentForm.location || undefined,
          ref: referralCode || undefined,
          visitorId: getVisitorId(),
          attribution: getFirstTouchAttribution(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Signup failed");
      }

      localStorage.removeItem(DRAFT_KEY);
      localStorage.removeItem(STEP_KEY);
      sessionStorage.removeItem("indocia-verified-signup");

      localStorage.setItem("indocia-token", data.token);

      localStorage.setItem("indocia-user", JSON.stringify(data.user));

      localStorage.setItem("indocia-tenant", JSON.stringify(data.tenant));

      toast.success("Business created 🎉");

      router.replace("/business?welcome=1");
    } catch (error) {
      console.error("Phone signup error:", error);

      trackSignup(
        "signup_failed",
        verifiedSignup
          ? "/signup/create"
          : otpSent
            ? "/signup/verify"
            : "/signup/otp",
      );

      toast.error(error instanceof Error ? error.message : "Signup failed");
    } finally {
      signupInFlightRef.current = false;
      setLoading(false);
    }
  };

  const resendSignupOtp = async () => {
    const cleanPhone = normalizePhone(formRef.current.phone);

    if (!cleanPhone) {
      toast.error("Please enter a valid phone number");
      return;
    }

    setResendingOtp(true);

    try {
      await requestLoginOtp(cleanPhone, { requireUserExists: false });
      setOtpPhone(cleanPhone);
      setOtp("");
      startOtpTimer();
      toast.success("A new OTP was sent");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to resend OTP",
      );
    } finally {
      setResendingOtp(false);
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
  // RESTORE SAVED FORM AFTER REFRESH
  // ============================================================

  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem(DRAFT_KEY);
      const savedStep = localStorage.getItem(STEP_KEY);

      let restoredForm = {
        ...INITIAL_FORM,
      };

      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);

          restoredForm = {
            ...INITIAL_FORM,
            ...parsed,
            setup: { ...(parsed.setup || {}) },
          };
        } catch (error) {
          console.error("Failed to parse signup draft:", error);
        }
      }

      /* IMPORTANT: if industry is provided in the URL, it always wins over
       * anything stored in localStorage. */
      let verified = null;
      if (isVerifiedFromLogin) {
        try {
          verified = JSON.parse(
            sessionStorage.getItem("indocia-verified-signup") || "null",
          );
        } catch {}
      }

      if (verified?.phone && verified?.accessToken) {
        restoredForm.phone = verified.phone;
        setVerifiedSignup(verified);
      }

      if (isIndustrySignup) {
        restoredForm.industry = industryFromUrl;
        restoredForm.template = templateFromUrl;
        restoredForm.setup = {
          ...getDefaultIndustrySetup(industryFromUrl),
          ...restoredForm.setup,
        };
      }

      setF(restoredForm);
      formRef.current = restoredForm;

      /* Industry signup always starts at Step 2.
       * Normal signup continues restoring the saved step. */
      if (verified?.phone && verified?.accessToken) {
        setStep(1);
      } else if (isIndustrySignup) {
        setStep(2);
      } else if (savedStep) {
        const parsedStep = Number(savedStep);

        if (parsedStep >= 1 && parsedStep <= 3) {
          setStep(parsedStep);
        }
      }
    } catch (error) {
      console.error("Failed to restore signup draft:", error);
    } finally {
      setIsHydrated(true);
    }
  }, [industryFromUrl, isIndustrySignup, templateFromUrl, isVerifiedFromLogin]);

  // ============================================================
  // SAVE FORM AUTOMATICALLY
  // ============================================================

  useEffect(() => {
    if (!isHydrated) return;

    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(f));

      localStorage.setItem(STEP_KEY, String(step));
    } catch (error) {
      console.error("Failed to save signup draft:", error);
    }
  }, [f, step, isHydrated]);

  // ============================================================
  // CHECK SLUG AVAILABILITY (DEBOUNCED)
  // Covers typing, "Use business name" and restoring a saved draft.
  // ============================================================

  useEffect(() => {
    if (!isHydrated) return;

    const slug = slugify(f.slug);
    const checkId = ++slugCheckSeqRef.current;

    /* Invalidate the previous result immediately so an outdated "available"
     * can never be submitted while the new slug is being checked. */
    slugAvailableRef.current = null;
    setSlugAvailable(null);
    setSlugError("");

    if (!slug) {
      setSlugChecking(false);
      return;
    }

    if (slug.length < 3) {
      slugAvailableRef.current = false;
      setSlugAvailable(false);
      setSlugError("Use at least 3 characters");
      setSlugChecking(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSlugChecking(true);

      try {
        const res = await fetch(
          `/api/check-slug?slug=${encodeURIComponent(slug)}`,
        );

        const data = await res.json();

        if (checkId !== slugCheckSeqRef.current) return;

        if (!res.ok) {
          slugAvailableRef.current = false;
          setSlugAvailable(false);
          setSlugError(data.error || "Unable to check slug");

          return;
        }

        slugAvailableRef.current = data.available;
        setSlugAvailable(data.available);
        setSlugError(data.error || "");
      } catch (error) {
        if (checkId !== slugCheckSeqRef.current) return;

        console.error("Slug check error:", error);
        slugAvailableRef.current = false;
        setSlugAvailable(false);
        setSlugError("Unable to check business name");
      } finally {
        if (checkId === slugCheckSeqRef.current) {
          setSlugChecking(false);
        }
      }
    }, 350);

    return () => clearTimeout(timer);
    // slugify is a stable pure helper defined in this component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.slug, isHydrated]);

  // ============================================================
  // WEB OTP API - automatically reads SMS OTP where supported
  // ============================================================

  useEffect(() => {
    if (!otpSent) {
      return;
    }

    if (typeof window === "undefined" || !("OTPCredential" in window)) {
      return;
    }

    let cancelled = false;

    const abortController = new AbortController();

    const readOtp = async () => {
      try {
        const credential = await navigator.credentials.get({
          otp: {
            transport: ["sms"],
          },
          signal: abortController.signal,
        });

        if (cancelled || !credential?.code) {
          return;
        }

        const receivedOtp = credential.code.replace(/\D/g, "").slice(0, 6);

        if (!receivedOtp) {
          return;
        }

        setOtp(receivedOtp);

        setTimeout(() => {
          otpRefs.current[Math.min(receivedOtp.length, 5)]?.focus();
        }, 50);

        if (receivedOtp.length === 6) {
          setTimeout(() => {
            document.getElementById("signup-phone-otp-form")?.requestSubmit();
          }, 200);
        }
      } catch {
        // Web OTP is optional. Manual OTP entry will still work.
      }
    };

    readOtp();

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [otpSent]);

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

  const signupSteps = verifiedSignup ? [1, 2] : [1, 2, 3];

  const stepLabels = {
    1: "Business",
    2: "Storefront",
    3: "Verify",
  };

  return (
    <>
      <div className="min-h-screen bg-gradient-to-br from-primary/5 via-white to-primary/5 px-3 py-4 sm:p-6">
        <div className="mx-auto w-full max-w-2xl py-4 sm:py-8">
          {/* BACK HOME */}

          <button
            type="button"
            onClick={() => router.back()}
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Back home
          </button>

          {/* HEADER */}

          <div className="mt-2 mb-4 text-center">
            <div className="inline-flex h-10 w-32 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xl font-black shadow-lg">
              <img
                src="/indocia.webp?v=2"
                alt="Indocia"
                className="h-12 w-28 rounded-xl object-cover"
              />
            </div>

            <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              Create your business
            </h1>

            <p className="text-sm text-muted-foreground">
              Step {step} of {verifiedSignup ? 2 : 3}
            </p>

            {referralName ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                <Sparkles className="h-3.5 w-3.5" />
                Referred by {referralName}
              </p>
            ) : null}
          </div>

          {/* CLICKABLE STEP BAR */}

          <div
            className="mb-3 flex items-center gap-1.5"
            role="group"
            aria-label="Signup steps"
          >
            {signupSteps.map((s) => {
              const active = s === step;
              const done = s < step;
              const reachable = done || active || (s === step + 1 && canNext());

              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStep(s)}
                  disabled={!reachable || loading}
                  aria-current={active ? "step" : undefined}
                  aria-label={`Step ${s}: ${stepLabels[s]}`}
                  className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-2 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : done
                        ? "border-primary/20 bg-primary/5 text-primary hover:bg-primary/10"
                        : reachable
                          ? "border-transparent bg-muted text-foreground hover:bg-muted/70"
                          : "border-transparent bg-muted/50 text-muted-foreground/60"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${
                      active
                        ? "bg-white/25 text-white"
                        : done
                          ? "bg-primary text-primary-foreground"
                          : "bg-white text-muted-foreground"
                    }`}
                  >
                    {done ? (
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    ) : (
                      s
                    )}
                  </span>

                  <span className="truncate">{stepLabels[s]}</span>
                </button>
              );
            })}
          </div>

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
                  {verifiedSignup && (
                    <div className="mb-6 space-y-2">
                      <Label>Your name *</Label>
                      <Input
                        placeholder="Your name"
                        value={f.ownerName}
                        maxLength={20}
                        onChange={(e) => set("ownerName", e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Your mobile number is already verified. Now choose the
                        type of business you want to create.
                      </p>
                    </div>
                  )}
                  <IndustryPicker
                    value={{ industry: f.industry, setup: f.setup }}
                    onChange={applyIndustrySelection}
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
                  <h2 className="text-xl font-bold mb-1">Your details</h2>

                  <p className="text-sm text-muted-foreground mb-5">
                    Verify your mobile number to create your business.
                  </p>

                  <div className="space-y-4">
                    {/* A direct signup still verifies both name and phone here.
                        Login-originated signup already captured number via OTP
                        and asks for name before the business steps. */}
                    {!verifiedSignup && (
                      <div>
                        <Label>Your name *</Label>

                        <Input
                          placeholder="Your name"
                          value={f.ownerName}
                          maxLength={20}
                          onChange={(e) => set("ownerName", e.target.value)}
                        />
                      </div>
                    )}

                    {!verifiedSignup && (
                      <div>
                        <Label>Phone number *</Label>
                        <PhoneInput
                          value={f.phone}
                          onChange={(nextPhone) => {
                            set("phone", nextPhone);
                            if (otpSent && nextPhone !== otpPhone) {
                              setOtpSent(false);
                              setOtp("");
                            }
                          }}
                          required
                        />
                      </div>
                    )}

                    {!verifiedSignup && otpSent && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label>Enter OTP</Label>

                          <span className="text-sm font-medium text-muted-foreground">
                            {timeLeft > 0
                              ? `Resend in ${timeLeft}s`
                              : "6-digit code"}
                          </span>
                        </div>

                        <AsyncSubmitForm
                          id="signup-phone-otp-form"
                          className="flex justify-center gap-2 sm:gap-3"
                          onSubmit={(event) => {
                            event.preventDefault();
                            return handlePhoneSignup();
                          }}
                          onPaste={handleOtpPaste}
                        >
                          {Array.from({ length: 6 }).map((_, index) => (
                            <Input
                              key={index}
                              ref={(element) => {
                                otpRefs.current[index] = element;
                              }}
                              type="text"
                              inputMode="numeric"
                              autoComplete={
                                index === 0 ? "one-time-code" : "off"
                              }
                              maxLength={1}
                              value={otp[index] || ""}
                              disabled={loading}
                              onChange={(e) =>
                                handleOtpChange(index, e.target.value)
                              }
                              onKeyDown={(e) => handleOtpKeyDown(index, e)}
                              className="h-12 min-w-0 flex-1 max-w-[44px] px-0 text-center text-lg font-semibold sm:h-14 sm:max-w-[48px]"
                              aria-label={`OTP digit ${index + 1}`}
                            />
                          ))}
                        </AsyncSubmitForm>

                        <p className="text-center text-xs text-muted-foreground">
                          Enter the 6-digit code sent to{" "}
                          <span className="font-medium">{otpPhone}</span>
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* NAVIGATION */}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              {/* BACK */}

              {step > 1 ? (
                <Button
                  variant="outline"
                  type="button"
                  disabled={loading}
                  onClick={() => setStep(step - 1)}
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
              ) : (
                <div />
              )}

              {/* STEP 1 & STEP 2 */}

              {step < 3 && (
                <Button
                  type="button"
                  disabled={loading || !canNext()}
                  onClick={() => {
                    if (verifiedSignup && step === 2) {
                      return handlePhoneSignup();
                    }
                    setStep(step + 1);
                  }}
                  className="bg-primary text-primary-foreground"
                  loadingText="Creating your business..."
                >
                  {verifiedSignup && step === 2 ? (
                    loading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Creating your business...
                      </>
                    ) : (
                      "Create your business"
                    )
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </>
                  )}
                </Button>
              )}

              {/* STEP 3 */}

              {step === 3 && (
                <div className="ml-auto flex max-w-full flex-col items-end gap-1.5">
                  <div
                    className={`relative ${!canPhoneSignup ? "opacity-40" : ""}`}
                  >
                    <Button
                      type="button"
                      disabled={!canPhoneSignup}
                      onClick={handlePhoneSignup}
                      loadingText={
                        otpSent ? "Creating your business..." : "Sending OTP..."
                      }
                    >
                      {loading ? (
                        <>
                          <Loader2
                            className="h-4 w-4 mr-2 animate-spin"
                            aria-hidden="true"
                          />
                          {otpSent
                            ? "Creating your business..."
                            : "Sending OTP..."}
                        </>
                      ) : verifiedSignup ? (
                        "Create your business"
                      ) : otpSent ? (
                        "Verify and create business"
                      ) : (
                        "Send OTP"
                      )}
                    </Button>

                    {!canPhoneSignup && (
                      <div className="absolute inset-0 z-10 cursor-not-allowed" />
                    )}
                  </div>

                  {!verifiedSignup && otpSent && (
                    <div className="flex max-w-full flex-wrap justify-end gap-x-3 gap-y-1 text-xs">
                      <button
                        type="button"
                        className="text-muted-foreground underline hover:text-foreground"
                        onClick={() => {
                          setOtpSent(false);
                          setOtp("");
                        }}
                        disabled={loading}
                      >
                        Change number
                      </button>

                      <button
                        type="button"
                        className="text-primary underline hover:text-primary/80"
                        onClick={resendSignupOtp}
                        disabled={
                          loading ||
                          resendingOtp ||
                          !normalizePhone(f.phone)
                        }
                      >
                        {resendingOtp ? "Sending..." : "Resend OTP"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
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
