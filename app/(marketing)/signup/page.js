"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import {
  ArrowRight,
  ArrowLeft,
  Loader2,
  Check,
  Store,
  Utensils,
  ShoppingBag,
  Scissors,
  Dumbbell,
  BedDouble,
  Wrench,
  Sparkles,
  Pencil,
} from "lucide-react";
import { getIndustry } from "@/lib/industries";
import {
  INDUSTRY_GROUPS,
  CUSTOM_INDUSTRY_SLUG,
  getIndustriesByGroup,
  getIndustryGroup,
  getIndustrySetup,
  getIndustryTemplate,
  getDefaultIndustrySetup,
  isKnownIndustry,
} from "@/lib/industry-setup";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";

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
  setup: {},
};

const DRAFT_KEY = "indocia-signup-draft";
const STEP_KEY = "indocia-signup-step";

/* Group → icon, used for the picker tiles and the theme preview. */
const GROUP_ICON = {
  food: Utensils,
  retail: ShoppingBag,
  beauty: Scissors,
  health: Dumbbell,
  spaces: BedDouble,
  everyday: Wrench,
  other: Sparkles,
};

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
   * the code is echoed back in the signup payload. Purely additive —
   * with no ref, signup behaves exactly as before.
   */
  const referralCode = String(searchParams.get("ref") || "")
    .trim()
    .toUpperCase();

  const [referralName, setReferralName] = useState(null);

  const [step, setStep] = useState(isIndustrySignup ? 2 : 1);
  const [loading, setLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpPhone, setOtpPhone] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);

  const otpRefs = useRef([]);

  const [slugChecking, setSlugChecking] = useState(false);
  const [slugAvailable, setSlugAvailable] = useState(null);
  const [slugError, setSlugError] = useState("");

  const slugAvailableRef = useRef(null);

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
   * The industry picker is a two-level drill-down. `groupChoice` is `undefined`
   * until the visitor acts (then we derive the open industry from any selected
   * business type), or an explicit group key once they pick one — with `null`
   * meaning "back to the full industry list".
   */
  const [groupChoice, setGroupChoice] = useState(undefined);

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

  /*
   * Setup questions for step 2. The business-type input is skipped there
   * once it was captured on step 1, but still renders when signup started
   * straight at step 2 via ?industry=other.
   */
  const setupFields = (industryMeta?.fields || []).filter(
    (field) =>
      !(isCustomIndustry && field.key === "businessType" && customBusinessType),
  );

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

  const setSetupField = (key, value) => {
    setF((prev) => ({
      ...prev,
      setup: { ...(prev.setup || {}), [key]: value },
    }));
  };

  /*
   * Selecting an industry resets the setup blob to that industry's
   * defaults so answers from a previously picked industry never leak into
   * a different one.
   */
  const chooseIndustry = (slug) => {
    setF((prev) => ({
      ...prev,
      industry: slug,
      template: getIndustryTemplate(slug),
      setup: getDefaultIndustrySetup(slug),
    }));
  };

  /*
   * Open a broad industry in the picker. If a business type from a *different*
   * industry was already selected, clear it so Continue can't carry a stale
   * choice forward.
   */
  const chooseGroup = (key) => {
    setGroupChoice(key);

    setF((prev) =>
      prev.industry && getIndustryGroup(prev.industry) !== key
        ? { ...prev, industry: null, template: "", setup: {} }
        : prev,
    );
  };

  /*
   * The free-text business type behind the "Other" choice. Picking it works
   * like picking any other industry — template and setup defaults are set
   * once, then only the typed value updates — so an answer from a previously
   * picked industry can never leak in.
   */
  const setCustomBusinessType = (value) => {
    setF((prev) => {
      const alreadyCustom = prev.industry === CUSTOM_INDUSTRY_SLUG;

      return {
        ...prev,
        industry: CUSTOM_INDUSTRY_SLUG,
        template: alreadyCustom
          ? prev.template
          : getIndustryTemplate(CUSTOM_INDUSTRY_SLUG),
        setup: {
          ...(alreadyCustom
            ? prev.setup
            : getDefaultIndustrySetup(CUSTOM_INDUSTRY_SLUG)),
          businessType: value,
        },
      };
    });
  };

  // ============================================================
  // KEEP FORM REF UPDATED
  // ============================================================

  useEffect(() => {
    formRef.current = f;
  }, [f]);

  useEffect(() => {
    slugAvailableRef.current = slugAvailable;
  }, [slugAvailable]);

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
  // CHECK SLUG
  // ============================================================

  const checkSlug = async (value) => {
    const slug = slugify(value);

    setF((prev) => ({ ...prev, slug }));

    setSlugAvailable(null);
    setSlugError("");

    if (!slug) {
      setSlugChecking(false);
      return;
    }

    if (slug.length < 3) {
      setSlugAvailable(false);
      setSlugError("Slug must be at least 3 characters");
      setSlugChecking(false);
      return;
    }

    setSlugChecking(true);

    try {
      const res = await fetch(
        `/api/check-slug?slug=${encodeURIComponent(slug)}`
      );

      const data = await res.json();

      if (!res.ok) {
        setSlugAvailable(false);
        slugAvailableRef.current = false;

        setSlugError(data.error || "Unable to check slug");

        return;
      }

      setSlugAvailable(data.available);
      slugAvailableRef.current = data.available;

      setSlugError(data.error || "");
    } catch (e) {
      console.error("Slug check error:", e);

      setSlugAvailable(false);
      setSlugError("Unable to check business name");
    } finally {
      setSlugChecking(false);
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

    const cleanWhatsapp = currentForm.whatsappNumber.replace(/\D/g, "");
    const cleanPhone = currentForm.phone.replace(/\D/g, "");

    if (!currentForm.ownerName.trim()) {
      toast.error("Please enter your name");
      return;
    }

    if (cleanWhatsapp.length !== 10) {
      toast.error("Please enter a valid 10-digit WhatsApp number");
      return;
    }

    if (cleanPhone.length !== 10) {
      toast.error("Please enter a valid 10-digit phone number");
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

    setLoading(true);

    try {
      if (!otpSent) {
        await requestLoginOtp(cleanPhone, { requireUserExists: false });
        setOtpSent(true);
        setOtpPhone(cleanPhone);
        setOtp("");
        startOtpTimer();
        toast.success("OTP sent to your phone");
        return;
      }

      const accessToken = await verifyLoginOtp(cleanPhone, otp);

      const res = await fetch("/api/signup/phone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accessToken,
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
          ref: referralCode || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Signup failed");
      }

      localStorage.removeItem(DRAFT_KEY);
      localStorage.removeItem(STEP_KEY);

      localStorage.setItem("indocia-token", data.token);

      localStorage.setItem("indocia-user", JSON.stringify(data.user));

      localStorage.setItem("indocia-tenant", JSON.stringify(data.tenant));

      toast.success("Business created 🎉");

      router.replace("/business?welcome=1");
    } catch (error) {
      console.error("Phone signup error:", error);

      toast.error(error instanceof Error ? error.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  const resendSignupOtp = async () => {
    const cleanPhone = formRef.current.phone.replace(/\D/g, "");

    if (cleanPhone.length !== 10) {
      toast.error("Please enter a valid 10-digit phone number");
      return;
    }

    setLoading(true);

    try {
      await requestLoginOtp(cleanPhone, { requireUserExists: false });
      setOtpPhone(cleanPhone);
      setOtp("");
      startOtpTimer();
      toast.success("A new OTP was sent");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to resend OTP"
      );
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // PHONE OTP BUTTON ENABLE CONDITION
  // ============================================================

  const canPhoneSignup =
    f.ownerName.trim().length > 0 &&
    f.phone.replace(/\D/g, "").length === 10 &&
    !loading;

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
      if (isIndustrySignup) {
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
  }, [industryFromUrl, isIndustrySignup, templateFromUrl]);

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
  // RECHECK SLUG AFTER REFRESH
  // ============================================================

  useEffect(() => {
    if (!isHydrated || !f.slug) return;

    const slug = slugify(f.slug);

    if (!slug || slug.length < 3) {
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      if (cancelled) return;

      setSlugChecking(true);
      slugAvailableRef.current = null;
      setSlugError("");

      try {
        const res = await fetch(
          `/api/check-slug?slug=${encodeURIComponent(slug)}`
        );

        const data = await res.json();

        if (cancelled) return;

        if (!res.ok) {
          setSlugAvailable(false);
          slugAvailableRef.current = false;

          setSlugError(data.error || "Unable to check slug");

          return;
        }

        setSlugAvailable(data.available);
        slugAvailableRef.current = data.available;

        setSlugError(data.error || "");
      } catch (error) {
        if (cancelled) return;

        console.error("Slug check error:", error);

        setSlugAvailable(false);
        setSlugError("Unable to check business name");
      } finally {
        if (!cancelled) {
          setSlugChecking(false);
        }
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated]);

  // ============================================================
  // WEB OTP API — automatically reads SMS OTP where supported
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
      return Boolean(f.industry) && !needsCustomType;
    }

    if (step === 2) {
      return (
        f.businessName.trim().length > 1 &&
        f.slug.trim().length >= 3 &&
        slugAvailable === true &&
        !slugChecking &&
        f.whatsappNumber.replace(/\D/g, "").length === 10 &&
        !needsCustomType
      );
    }

    if (step === 3) {
      return f.ownerName.trim().length > 0;
    }

    return true;
  };

  const industriesByGroup = useMemo(() => getIndustriesByGroup(), []);

  /*
   * Which broad industry is open in the picker. An explicit choice wins; when
   * a business type is already selected (restored draft or ?industry=… in the
   * URL) we fall back to its group so the right list opens directly.
   */
  const selectedGroupKey = f.industry ? getIndustryGroup(f.industry) : null;

  const activeGroupKey = groupChoice === undefined ? selectedGroupKey : groupChoice;

  const activeGroupMeta =
    industriesByGroup.find((group) => group.key === activeGroupKey) || null;

  return (
    <>
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-white to-rose-50 p-4">
        <div className="container mx-auto max-w-2xl py-8">
          {/* BACK HOME */}

          <button
            type="button"
            onClick={() => router.back()}
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Back home
          </button>

          {/* HEADER */}

          <div className="mt-4 mb-6 text-center">
            <div className="inline-flex h-10 w-32 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 text-white text-xl font-black shadow-lg">
              <img
                src="/indocia.webp"
                alt="Indocia"
                className="h-12 w-28 rounded-xl object-cover"
              />
            </div>

            <h1 className="mt-3 text-3xl font-black">Create your business</h1>

            <p className="text-sm text-muted-foreground">Step {step} of 3</p>

            {referralName ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                <Sparkles className="h-3.5 w-3.5" />
                Referred by {referralName}
              </p>
            ) : null}
          </div>

          {/* PROGRESS */}

          <div className="flex items-center gap-2 mb-6">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 flex-1 rounded-full ${
                  s <= step
                    ? "bg-gradient-to-r from-orange-500 to-rose-500"
                    : "bg-neutral-200"
                }`}
              />
            ))}
          </div>

          {/* CARD */}

          <Card className="p-6 md:p-8">
            <AnimatePresence mode="wait">
              {/* STEP 1 — INDUSTRY PICKER */}

              {step === 1 && (
                <motion.div
                  key="1"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  {!activeGroupMeta ? (
                    <>
                      <div className="mb-4">
                        <h2 className="text-xl font-bold mb-1">
                          Choose your industry
                        </h2>

                        <p className="text-sm text-muted-foreground">
                          Pick the industry that fits you best — we&apos;ll then
                          show the business types inside it.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {industriesByGroup.map((group) => {
                          const GroupIcon = GROUP_ICON[group.key] || Sparkles;
                          const groupSelected = selectedGroupKey === group.key;

                          return (
                            <button
                              key={group.key}
                              type="button"
                              onClick={() => chooseGroup(group.key)}
                              className="flex flex-col items-start gap-2 rounded-xl border-2 p-3 text-left transition hover:border-neutral-300"
                              style={{
                                borderColor: groupSelected
                                  ? "#ea580c"
                                  : "#e5e5e5",
                              }}
                              aria-pressed={groupSelected}
                            >
                              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-black/[0.04]">
                                <GroupIcon className="h-4 w-4" />
                              </span>

                              <span className="text-sm font-semibold leading-tight">
                                {group.label}
                              </span>

                              <span className="text-[11px] leading-tight text-muted-foreground">
                                {group.blurb}
                              </span>

                              <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                {group.key === CUSTOM_INDUSTRY_SLUG
                                  ? "Custom type"
                                  : `${group.industries.length} business ${
                                      group.industries.length === 1
                                        ? "type"
                                        : "types"
                                    }`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mb-4">
                        <button
                          type="button"
                          onClick={() => setGroupChoice(null)}
                          className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:underline"
                        >
                          <ArrowLeft className="h-3 w-3" />
                          All industries
                        </button>

                        <h2 className="text-xl font-bold mb-1">
                          {activeGroupKey === CUSTOM_INDUSTRY_SLUG
                            ? "Other business type"
                            : activeGroupMeta.label}
                        </h2>

                        <p className="text-sm text-muted-foreground">
                          {activeGroupKey === CUSTOM_INDUSTRY_SLUG
                            ? "Don't see your business in the list? Tell us what you do and we'll build a starter storefront around it."
                            : "Choose your business type and we'll set up matching sample categories, products or services and a theme."}
                        </p>
                      </div>

                      {activeGroupKey === CUSTOM_INDUSTRY_SLUG ? (
                        <div
                          className="rounded-xl border-2 p-4"
                          style={{
                            borderColor: isCustomIndustry ? "#475569" : "#e5e5e5",
                          }}
                        >
                          <Label htmlFor="custom-business-type">
                            Your business type *
                          </Label>

                          <Input
                            id="custom-business-type"
                            placeholder="e.g. Bicycle repair shop, Pet café, Cyber café"
                            maxLength={60}
                            autoComplete="off"
                            value={f.setup?.businessType || ""}
                            onChange={(e) =>
                              setCustomBusinessType(e.target.value)
                            }
                          />

                          <p className="mt-2 text-xs text-muted-foreground">
                            Whatever you type becomes your business type — it
                            does not have to exist in our list.
                          </p>
                        </div>
                      ) : (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {activeGroupMeta.industries.map((industry) => {
                          const setup = getIndustrySetup(industry.slug);
                          const selected = f.industry === industry.slug;

                          return (
                            <button
                              key={industry.slug}
                              type="button"
                              onClick={() => chooseIndustry(industry.slug)}
                              className={`relative flex items-center gap-2 rounded-xl border-2 p-3 text-left transition ${
                                selected
                                  ? "shadow-md"
                                  : "hover:border-neutral-300"
                              }`}
                              style={
                                selected
                                  ? {
                                      borderColor:
                                        setup?.color || "#ea580c",
                                      background: setup?.tint || "#fff7ed",
                                    }
                                  : { borderColor: "#e5e5e5" }
                              }
                              aria-pressed={selected}
                            >
                              <span
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg"
                                style={{
                                  backgroundColor: selected
                                    ? "rgba(255,255,255,0.7)"
                                    : "rgba(0,0,0,0.04)",
                                }}
                                aria-hidden="true"
                              >
                                {industry.icon}
                              </span>

                              <span className="min-w-0 flex-1 text-xs font-semibold leading-tight">
                                {industry.label}
                              </span>

                              {selected && (
                                <Check
                                  className="h-4 w-4 shrink-0"
                                  style={{ color: setup?.color }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      )}
                    </>
                  )}
                </motion.div>
              )}

              {/* STEP 2 — BUSINESS DETAILS + INDUSTRY SETUP */}

              {step === 2 && (
                <motion.div
                  key="2"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                >
                  <div className="mb-1">
                    <h2 className="text-xl font-bold">
                      {industryMeta && businessTypeName
                        ? `About your ${businessTypeName}`
                        : "Business details"}
                    </h2>

                    <p className="text-sm text-muted-foreground mb-5">
                      This will appear on your storefront.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {/* BUSINESS NAME */}

                    <div>
                      <Label>Business name *</Label>

                      <Input
                        placeholder={businessNamePlaceholder}
                        value={f.businessName}
                        maxLength={50}
                        onChange={(e) => set("businessName", e.target.value)}
                      />
                    </div>

                    {/* INDUSTRY BADGE */}

                    {industryMeta && (
                      <div
                        className="flex items-center gap-3 rounded-xl border p-3"
                        style={{ borderColor: theme.color + "40" }}
                      >
                        <span
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-lg"
                          style={{
                            backgroundColor: theme.color + "15",
                          }}
                          aria-hidden="true"
                        >
                          {industryMeta.icon}
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">
                            {businessTypeName || industryMeta.label}
                          </p>
                          <p className="text-xs capitalize text-muted-foreground">
                            {INDUSTRY_GROUPS.find(
                              (g) => g.key === industryMeta.group
                            )?.label || "Industry"}
                          </p>
                        </div>

                        {!isIndustrySignup && (
                          <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:underline"
                          >
                            <Pencil className="h-3 w-3" />
                            Change
                          </button>
                        )}
                      </div>
                    )}

                    {/* SLUG */}

                    <div>
                      <Label>Storefront link *</Label>

                      <div className="flex items-center gap-0">
                        <div className="flex h-10 items-center rounded-l-md border border-r-0 bg-muted px-3 text-sm text-muted-foreground">
                          https://
                        </div>

                        <Input
                          className="rounded-l-none rounded-r-none"
                          placeholder="your-shop"
                          value={f.slug}
                          maxLength={40}
                          onChange={(e) => checkSlug(e.target.value)}
                        />

                        <div className="flex h-10 items-center rounded-r-md border border-l-0 bg-muted px-3 text-sm text-muted-foreground whitespace-nowrap">
                          .indocia.in
                        </div>
                      </div>

                      <div className="mt-2 min-h-[20px] text-xs">
                        {slugChecking ? (
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Checking availability...
                          </span>
                        ) : slugAvailable === true ? (
                          <span className="text-green-600">
                            ✓ This subdomain name is available
                          </span>
                        ) : slugAvailable === false ? (
                          <span className="text-red-600">{slugError}</span>
                        ) : (
                          <span className="text-muted-foreground">
                            Choose a unique subdomain for your business URL.
                          </span>
                        )}
                      </div>
                    </div>

                    {/* WHATSAPP */}

                    <div>
                      <Label>
                        WhatsApp number *{" "}
                        <span className="text-xs text-muted-foreground">
                          (digits only)
                        </span>
                      </Label>

                      <Input
                        placeholder="Enter WhatsApp number"
                        value={f.whatsappNumber}
                        maxLength={10}
                        onChange={(e) =>
                          set(
                            "whatsappNumber",
                            e.target.value.replace(/\D/g, "")
                          )
                        }
                      />
                    </div>

                    {/* TAGLINE */}

                    <div>
                      <Label>Tagline (optional)</Label>

                      <Input
                        placeholder="Handcrafted with love"
                        value={f.tagline}
                        maxLength={250}
                        onChange={(e) => set("tagline", e.target.value)}
                      />
                    </div>

                    {/* ADDRESS */}

                    <div>
                      <Label>Shop address (optional)</Label>

                      <Input
                        placeholder="Street, City"
                        value={f.address}
                        maxLength={150}
                        onChange={(e) => set("address", e.target.value)}
                      />
                    </div>
                  </div>

                  {/* INDUSTRY-SPECIFIC SETUP FIELDS */}

                  {setupFields.length > 0 && (
                    <div className="mt-5 space-y-3 rounded-xl border p-4">
                      <h3 className="text-sm font-semibold">
                        {industryMeta.setupTitle}
                      </h3>

                      <p className="text-xs text-muted-foreground">
                        {industryMeta.setupDescription}
                      </p>

                      <div className="space-y-3">
                        {setupFields.map((field) => (
                          <div key={field.key}>
                            {field.type === "checkbox" ? (
                              <label className="flex items-start gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
                                  checked={Boolean(f.setup?.[field.key])}
                                  onChange={(e) =>
                                    setSetupField(field.key, e.target.checked)
                                  }
                                />

                                <span className="text-sm font-medium">
                                  {field.label}
                                  {field.hint && (
                                    <span className="block text-xs font-normal text-muted-foreground">
                                      {field.hint}
                                    </span>
                                  )}
                                </span>
                              </label>
                            ) : (
                              <>
                                <Label className="text-xs">
                                  {field.label}
                                  {field.hint && (
                                    <span className="ml-1 text-muted-foreground/70">
                                      ({field.hint})
                                    </span>
                                  )}
                                </Label>

                                <Input
                                  type={
                                    field.type === "number" ? "number" : "text"
                                  }
                                  inputMode={
                                    field.type === "number"
                                      ? "numeric"
                                      : "text"
                                  }
                                  placeholder={field.placeholder}
                                  maxLength={field.type === "number" ? 10 : 80}
                                  value={f.setup?.[field.key] ?? ""}
                                  onChange={(e) =>
                                    setSetupField(field.key, e.target.value)
                                  }
                                />
                              </>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* RECOMMENDED FEATURES (informational only) */}

                      {industryMeta.recommendedFeatures?.length > 0 && (
                        <p className="pt-1 text-[11px] text-muted-foreground">
                          Commonly activated for a{" "}
                          {businessTypeName || industryMeta.label}:{" "}
                          <span className="capitalize">
                            {industryMeta.recommendedFeatures
                              .map((key) =>
                                String(key)
                                  .replace(/([A-Z])/g, " $1")
                                  .trim()
                              )
                              .join(", ")}
                          </span>
                          . You can turn these on later from Features.
                        </p>
                      )}
                    </div>
                  )}

                  {/* PREVIEW URL */}

                  <div
                    className="mt-6 rounded-lg border p-3 flex items-center gap-3 text-sm"
                    style={{
                      background: theme.tint,
                      borderColor: theme.color + "40",
                    }}
                  >
                    <theme.icon
                      className="h-5 w-5"
                      style={{ color: theme.color }}
                    />

                    <div>
                      Your business will be at{" "}
                      <b>
                        https://
                        {f.slug || "your-shop"}.indocia.in
                      </b>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* STEP 3 — OWNER + OTP */}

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
                    {/* YOUR NAME */}

                    <div>
                      <Label>Your name *</Label>

                      <Input
                        placeholder="Your name"
                        value={f.ownerName}
                        maxLength={20}
                        onChange={(e) => set("ownerName", e.target.value)}
                      />
                    </div>

                    <div>
                      <Label>Phone number *</Label>
                      <Input
                        type="tel"
                        placeholder="Enter phone number"
                        value={f.phone}
                        maxLength={10}
                        onChange={(e) => {
                          const nextPhone = e.target.value.replace(/\D/g, "");
                          set("phone", nextPhone);
                          if (otpSent && nextPhone !== otpPhone) {
                            setOtpSent(false);
                            setOtp("");
                          }
                        }}
                        required
                      />
                    </div>

                    {otpSent && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label>Enter OTP</Label>

                          <span className="text-sm font-medium text-muted-foreground">
                            {timeLeft > 0
                              ? `Resend in ${timeLeft}s`
                              : "6-digit code"}
                          </span>
                        </div>

                        <form
                          id="signup-phone-otp-form"
                          className="flex justify-center gap-2 sm:gap-3"
                          onSubmit={(event) => {
                            event.preventDefault();
                            handlePhoneSignup();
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
                              onKeyDown={(e) =>
                                handleOtpKeyDown(index, e)
                              }
                              className="h-12 w-11 text-center text-lg font-semibold sm:h-14 sm:w-12"
                              aria-label={`OTP digit ${index + 1}`}
                            />
                          ))}
                        </form>

                        <p className="text-center text-xs text-muted-foreground">
                          Enter the 6-digit code sent to{" "}
                          <span className="font-medium">+91 {otpPhone}</span>
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* NAVIGATION */}

            <div className="mt-8 flex items-center justify-between">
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
                  disabled={!canNext()}
                  onClick={() => setStep(step + 1)}
                  className="bg-gradient-to-r from-orange-500 to-rose-500"
                >
                  Continue
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              )}

              {/* STEP 3 */}

              {step === 3 && (
                <div
                  className={`relative flex justify-end ${
                    !canPhoneSignup ? "opacity-40" : ""
                  }`}
                >
                  <Button
                    type="button"
                    disabled={!canPhoneSignup}
                    onClick={handlePhoneSignup}
                  >
                    {loading
                      ? "Please wait..."
                      : otpSent
                        ? "Verify and create business"
                        : "Send OTP"}
                  </Button>

                  {otpSent && (
                    <div className="absolute top-full right-0 mt-2 flex gap-3 text-xs">
                      <button
                        type="button"
                        className="text-muted-foreground underline"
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
                        className="text-primary underline"
                        onClick={resendSignupOtp}
                        disabled={
                          loading ||
                          f.phone.replace(/\D/g, "").length !== 10
                        }
                      >
                        Resend OTP
                      </button>
                    </div>
                  )}

                  {!canPhoneSignup && (
                    <div className="absolute inset-0 z-10 cursor-not-allowed" />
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
