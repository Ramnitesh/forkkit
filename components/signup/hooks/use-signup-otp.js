"use client";

import { useEffect, useRef, useState } from "react";
import { OTP_EXPIRY_SECONDS } from "../constants";

/* The code boxes: what was typed, the resend countdown and SMS auto-fill. */
export function useSignupOtp() {
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpPhone, setOtpPhone] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);

  const otpRefs = useRef([]);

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

  return {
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
  };
}
