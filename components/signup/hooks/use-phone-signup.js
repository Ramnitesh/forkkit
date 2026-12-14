"use client";

import { storeBusinessSession } from "@/lib/auth/business-session";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { CUSTOM_INDUSTRY_SLUG } from "@/lib/business/industry-setup";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/auth/phone-auth";
import { normalizePhone } from "@/lib/core/phone";
import { getFirstTouchAttribution, getVisitorId, sendVisitorEvent } from "@/lib/core/visitor-tracking";
import { DRAFT_KEY, STEP_KEY } from "../constants";

/* Sends the code, then creates the business once the number is verified. */
export function usePhoneSignup({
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
}) {
  const [loading, setLoading] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const signupInFlightRef = useRef(false);
  /*
   * A one-time code cannot be checked twice. Once it is accepted, keep the
   * session so that a failed "create business" can simply be tried again.
   */
  const verifiedPhoneRef = useRef(null);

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

      /* Only while the code step is open: "Change number" closes it. */
      if (
        !accessToken &&
        otpSent &&
        verifiedPhoneRef.current?.phone === cleanPhone
      ) {
        accessToken = verifiedPhoneRef.current.accessToken;
      }

      if (!accessToken && !otpSent) {
        trackSignup("signup_attempt", "/signup");
        await requestLoginOtp(cleanPhone, { requireUserExists: false });
        verifiedPhoneRef.current = null;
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
        verifiedPhoneRef.current = { phone: cleanPhone, accessToken };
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
        /* The server no longer accepts this session: verify again. */
        if (res.status === 401) verifiedPhoneRef.current = null;

        throw new Error(data.error || "Signup failed");
      }

      localStorage.removeItem(DRAFT_KEY);
      localStorage.removeItem(STEP_KEY);
      sessionStorage.removeItem("indocia-verified-signup");

      storeBusinessSession();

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
      verifiedPhoneRef.current = null;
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

  return { loading, resendingOtp, handlePhoneSignup, resendSignupOtp };
}
