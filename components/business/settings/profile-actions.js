import { toast } from "sonner";
import { normalizePhone } from "@/lib/core/phone";
import { requestLoginOtp } from "@/lib/auth/phone-auth";

/* The verified mobile change and saving the profile. */
export function createProfileActions({
  setPhoneDraft,
  user,
  setPhoneOtp,
  setPhoneOtpSent,
  setPhoneOtpSeconds,
  setPhoneChangeOpen,
  setSendingPhoneOtp,
  setVerifyingPhoneOtp,
  phoneDraft,
  phoneOtp,
  setUser,
  setSavedUser,
  savingBusiness,
  savingProfile,
  uploading,
  isProfileDirty,
  validateProfile,
  setSavingProfile,
}) {
  // =========================================================
  // CHANGE MOBILE WITH OTP
  // =========================================================

  const openPhoneChange = () => {
    setPhoneDraft(user?.phone || "");
    setPhoneOtp("");
    setPhoneOtpSent(false);
    setPhoneOtpSeconds(0);
    setPhoneChangeOpen(true);
  };

  const closePhoneChange = () => {
    setPhoneChangeOpen(false);
    setPhoneOtp("");
    setPhoneOtpSent(false);
    setPhoneOtpSeconds(0);
    setSendingPhoneOtp(false);
    setVerifyingPhoneOtp(false);
  };

  const sendPhoneOtp = async () => {
    const clean = normalizePhone(phoneDraft);

    if (!clean) {
      toast.error("Enter a valid mobile number");
      return;
    }

    if (clean === normalizePhone(user?.phone)) {
      toast.error("Enter a different mobile number");
      return;
    }

    setSendingPhoneOtp(true);

    try {
      /* requireUserExists: false keeps an already-registered business number
       * from being reassigned to this profile. */
      await requestLoginOtp(clean, { requireUserExists: false });
      setPhoneOtp("");
      setPhoneOtpSent(true);
      setPhoneOtpSeconds(60);
      toast.success(`OTP sent to ${clean}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to send OTP",
      );
    } finally {
      setSendingPhoneOtp(false);
    }
  };

  const verifyPhoneOtp = async () => {
    const clean = normalizePhone(phoneDraft);
    const code = String(phoneOtp || "").replace(/\D/g, "");

    if (!clean) {
      toast.error("Enter a valid mobile number");
      return;
    }

    if (code.length !== 6) {
      toast.error("Enter the complete 6-digit OTP");
      return;
    }

    const token = localStorage.getItem("indocia-token");

    if (!token) {
      toast.error("Please login again");
      return;
    }

    setVerifyingPhoneOtp(true);

    try {
      const res = await fetch("/api/business/user/update-phone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone: clean, code }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Unable to verify OTP");
      }

      if (data.user) {
        setUser(data.user);
        setSavedUser(data.user);
      } else {
        setUser((prev) => {
          const next = { ...prev, phone: clean };
          setSavedUser(next);
          return next;
        });
      }

      closePhoneChange();
      toast.success("Mobile number updated successfully");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to update mobile number",
      );
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  // =========================================================
  // SAVE PROFILE
  // =========================================================

  const saveProfile = async () => {
    if (savingBusiness || savingProfile || uploading !== null) {
      return;
    }

    if (!isProfileDirty) {
      return;
    }

    if (!validateProfile()) {
      return;
    }

    try {
      setSavingProfile(true);

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        toast.error("Please login again");
        return;
      }

      // ONLY USER PROFILE DATA. Mobile numbers are written by the OTP flow
      // below, never by this plain profile save. Do not send an empty email:
      // users.email is unique and phone-only accounts have no email.
      const profileData = {
        name: (user.name || user.ownerName || "").trim(),
      };

      const email = (user.email || "").trim();

      if (email) {
        profileData.email = email;
      }

      /*
       * IMPORTANT:
       *
       * This request updates the logged-in USER.
       * It does NOT update the tenant/business.
       */
      const res = await fetch("/api/business/user", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(profileData),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Failed to save profile");
      }

      if (data.user) {
        setUser(data.user);
        setSavedUser(data.user);
      } else {
        setUser((prev) => {
          const next = {
            ...prev,
            name: profileData.name,
            email: profileData.email || prev.email,
          };
          setSavedUser(next);
          return next;
        });
      }

      toast.success("Profile saved successfully");
    } catch (error) {
      console.error("Save profile error:", error);

      toast.error(error.message || "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  };

  return {
    openPhoneChange,
    closePhoneChange,
    sendPhoneOtp,
    verifyPhoneOtp,
    saveProfile,
  };
}
