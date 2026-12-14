"use client";

import { useEffect, useState } from "react";
import { getDefaultIndustrySetup } from "@/lib/business/industry-setup";
import { DRAFT_KEY, INITIAL_FORM, STEP_KEY } from "../constants";

/* Restores a half-finished signup after a refresh and keeps saving it. */
export function useSignupDraft({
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
}) {
  const [isHydrated, setIsHydrated] = useState(false);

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
  }, [
    industryFromUrl,
    isIndustrySignup,
    templateFromUrl,
    isVerifiedFromLogin,
    formRef,
    setF,
    setStep,
    setVerifiedSignup,
  ]);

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

  return isHydrated;
}
