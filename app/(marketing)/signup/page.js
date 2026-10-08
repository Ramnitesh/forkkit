"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import {
  Cake,
  ChefHat,
  UtensilsCrossed,
  Utensils,
  Store,
  ArrowRight,
  ArrowLeft,
  Leaf,
  Loader2,
  Scissors,
} from "lucide-react";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/phone-auth";

const OTP_EXPIRY_SECONDS = 60;

const TEMPLATES = [
  {
    id: "bakery",
    label: "Bakery",
    icon: Cake,
    color: "#a0522d",
    accent: "#d4a373",
    tint: "#fdf6ec",
  },
  {
    id: "restaurant",
    label: "Restaurant",
    icon: Utensils,
    color: "#b91c1c",
    accent: "#fca5a5",
    tint: "#fef2f2",
  },
  {
    id: "salon",
    label: "Salon",
    icon: Scissors,
    color: "#b83de8",
    accent: "#9a59e0",
    tint: "#faf5ff",
  },
  {
    id: "fresh_market",
    label: "Fruits & Vegetables",
    icon: Leaf,
    color: "#16a34a",
    accent: "#93dfa4",
    tint: "#f0fdf4",
  },
  // {
  //   id: "home_baker",
  //   label: "Home baker",
  //   icon: ChefHat,
  //   color: "#c2410c",
  //   accent: "#fed7aa",
  //   tint: "#fff7ed",
  // },
  // {
  //   id: "tiffin",
  //   label: "Tiffin service",
  //   icon: UtensilsCrossed,
  //   color: "#065f46",
  //   accent: "#a7f3d0",
  //   tint: "#ecfdf5",
  // },
  // {
  //   id: "cloud_kitchen",
  //   label: "Cloud kitchen",
  //   icon: Store,
  //   color: "#0f766e",
  //   accent: "#99f6e4",
  //   tint: "#f0fdfa",
  // },
];

const INITIAL_FORM = {
  template: "bakery",
  businessName: "",
  slug: "",
  tagline: "",
  ownerName: "",
  email: "",
  whatsappNumber: "",
  phone: "",
  address: "",
};

const DRAFT_KEY = "indocia-signup-draft";
const STEP_KEY = "indocia-signup-step";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const industryFromUrl = searchParams.get("industry");
  const fromUrl = searchParams.get("from");

  const validIndustryFromUrl = TEMPLATES.some(
    (template) => template.id === industryFromUrl,
  );

  const isIndustrySignup = validIndustryFromUrl;

  const [step, setStep] = useState(validIndustryFromUrl ? 2 : 1);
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

  const [f, setF] = useState(() => ({
    ...INITIAL_FORM,
    ...(validIndustryFromUrl
      ? {
          template: industryFromUrl,
        }
      : {}),
  }));

  const formRef = useRef(f);

  const [isHydrated, setIsHydrated] = useState(false);

  const t = TEMPLATES.find((x) => x.id === f.template) || TEMPLATES[0];

  // ============================================================
  // SET FIELD
  // ============================================================

  const set = (k, v) => {
    setF((prev) => ({
      ...prev,
      [k]: v,
    }));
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
  // Allows letters, numbers and "-"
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

    setF((prev) => ({
      ...prev,
      slug,
    }));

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
        `/api/check-slug?slug=${encodeURIComponent(slug)}`,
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
          businessName: currentForm.businessName,
          slug: currentForm.slug,
          tagline: currentForm.tagline,
          ownerName: currentForm.ownerName,
          whatsappNumber: cleanWhatsapp,
          phone: cleanPhone,
          address: currentForm.address,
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
        error instanceof Error ? error.message : "Unable to resend OTP",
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
          };
        } catch (error) {
          console.error("Failed to parse signup draft:", error);
        }
      }

      /*
       * IMPORTANT:
       * If industry is provided in the URL, it always wins over
       * anything stored in localStorage.
       */
      if (validIndustryFromUrl) {
        restoredForm.template = industryFromUrl;
      }

      setF(restoredForm);
      formRef.current = restoredForm;

      /*
       * Industry signup always starts at Step 2.
       *
       * Normal signup continues restoring the saved step.
       */
      if (validIndustryFromUrl) {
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
  }, [industryFromUrl, validIndustryFromUrl]);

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
          `/api/check-slug?slug=${encodeURIComponent(slug)}`,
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
  }, [isHydrated]);

  // ============================================================
  // WEB OTP API
  // Automatically reads SMS OTP where supported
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
        // Web OTP is optional.
        // Manual OTP entry will still work.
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
    if (step === 1) {
      return !!f.template;
    }

    if (step === 2) {
      return (
        f.businessName.trim().length > 1 &&
        f.slug.trim().length >= 3 &&
        slugAvailable === true &&
        !slugChecking &&
        f.whatsappNumber.replace(/\D/g, "").length === 10
      );
    }

    if (step === 3) {
      return f.ownerName.trim().length > 0;
    }

    return true;
  };

  return (
    <>
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-white to-rose-50 p-4">
        <div className="container mx-auto max-w-2xl py-8">
          {/* =====================================================
              BACK HOME
          ====================================================== */}

          <button
            type="button"
            onClick={() => router.back()}
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Back home
          </button>

          {/* =====================================================
              HEADER
          ====================================================== */}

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
          </div>

          {/* =====================================================
              PROGRESS
          ====================================================== */}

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

          {/* =====================================================
              CARD
          ====================================================== */}

          <Card className="p-6 md:p-8">
            <AnimatePresence mode="wait">
              {/* =================================================
                  STEP 1
              ================================================== */}

              {step === 1 && (
                <motion.div
                  key="1"
                  initial={{
                    opacity: 0,
                    x: 20,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                  }}
                  exit={{
                    opacity: 0,
                    x: -20,
                  }}
                >
                  <h2 className="text-xl font-bold mb-1">
                    What kind of business?
                  </h2>

                  <p className="text-sm text-muted-foreground mb-5">
                    We'll set up sample categories and a matching theme.
                  </p>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {TEMPLATES.map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        onClick={() => set("template", x.id)}
                        className={`p-4 rounded-xl border-2 text-left transition ${
                          f.template === x.id
                            ? "shadow-md"
                            : "hover:border-neutral-300"
                        }`}
                        style={
                          f.template === x.id
                            ? {
                                borderColor: x.color,
                                background: x.tint,
                              }
                            : {
                                borderColor: "#e5e5e5",
                              }
                        }
                      >
                        <x.icon
                          className="h-6 w-6"
                          style={{
                            color: x.color,
                          }}
                        />

                        <div className="mt-2 font-semibold text-sm">
                          {x.label}
                        </div>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* =================================================
                  STEP 2
              ================================================== */}

              {step === 2 && (
                <motion.div
                  key="2"
                  initial={{
                    opacity: 0,
                    x: 20,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                  }}
                  exit={{
                    opacity: 0,
                    x: -20,
                  }}
                >
                  <h2 className="text-xl font-bold mb-1">Business details</h2>

                  <p className="text-sm text-muted-foreground mb-5">
                    This will appear on your business.
                  </p>

                  <div className="space-y-4">
                    {/* BUSINESS NAME */}

                    <div>
                      <Label>Business name *</Label>

                      <Input
                        placeholder="e.g. Sweet Crumbs Bakery"
                        value={f.businessName}
                        maxLength={50}
                        onChange={(e) => set("businessName", e.target.value)}
                      />
                    </div>

                    {/* SLUG */}

                    <div>
                      <Label>Business name *</Label>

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
                        placeholder="Enter whatsApp number"
                        value={f.whatsappNumber}
                        maxLength={10}
                        onChange={(e) =>
                          set(
                            "whatsappNumber",
                            e.target.value.replace(/\D/g, ""),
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

                  {/* PREVIEW URL */}

                  <div
                    className="mt-6 rounded-lg border p-3 flex items-center gap-3 text-sm"
                    style={{
                      background: t.tint,
                      borderColor: t.color + "40",
                    }}
                  >
                    <t.icon
                      className="h-5 w-5"
                      style={{
                        color: t.color,
                      }}
                    />

                    <div>
                      Your business will be at{" "}
                      <b>
                        https://
                        {f.slug || "your-shop"}
                        .indocia.in
                      </b>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* =================================================
                  STEP 3
              ================================================== */}

              {step === 3 && (
                <motion.div
                  key="3"
                  initial={{
                    opacity: 0,
                    x: 20,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                  }}
                  exit={{
                    opacity: 0,
                    x: -20,
                  }}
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
                            6-digit code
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
                              onKeyDown={(e) => handleOtpKeyDown(index, e)}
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

            {/* ===================================================
                NAVIGATION
            ==================================================== */}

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

              {/* =================================================
                  STEP 1 & STEP 2
              ================================================== */}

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

              {/* =================================================
                  STEP 3
                  PHONE OTP BUTTON
              ================================================== */}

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
                          loading || f.phone.replace(/\D/g, "").length !== 10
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

          {/* =====================================================
              LOGIN
          ====================================================== */}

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
