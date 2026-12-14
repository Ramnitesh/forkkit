import { toast } from "sonner";
import { normalizePhone } from "@/lib/core/phone";
import { normalizeBusinessHours, WEEK_DAYS, formatTimeShort } from "@/lib/business/business-hours";
import { isValidUpiId } from "@/lib/payments/payment-settings";
import { toMinutesOfDay } from "./helpers";

/* What must be right before saving. */
export function createSettingsValidation({
  t,
  setActiveTab,
  isStay,
  stayTimes,
  setActiveDay,
  paymentSettings,
  user,
}) {
  // =========================================================
  // BUSINESS VALIDATION
  // =========================================================

  const validateBusiness = () => {
    if (!t) {
      toast.error("Business information is not loaded");
      return false;
    }

    // BUSINESS NAME
    if (!t.name?.trim()) {
      toast.error("Business name is required");
      setActiveTab("business");
      return false;
    }

    // WHATSAPP - accept both legacy 10-digit numbers and E.164 from PhoneInput.
    const cleanWhatsapp = normalizePhone(t.whatsappNumber);

    if (!cleanWhatsapp) {
      toast.error("Please enter a valid WhatsApp number");
      setActiveTab("business");
      return false;
    }

    // BUSINESS PHONE
    const cleanPhone = normalizePhone(t.phone);

    if (!cleanPhone) {
      toast.error("Please enter a valid business phone number");
      setActiveTab("business");
      return false;
    }

    if (
      t.businessEmail &&
      t.businessEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.businessEmail.trim())
    ) {
      toast.error("Please enter a valid business email");
      setActiveTab("business");
      return false;
    }

    // ADDRESS
    if (!t.address?.trim()) {
      toast.error("Address is required");
      setActiveTab("business");
      return false;
    }

    // LOGO
    if (!t.logo?.trim()) {
      toast.error("Business logo is required");
      setActiveTab("business");
      return false;
    }

    // BANNER
    if (!t.banner?.trim()) {
      toast.error("Business banner is required");
      setActiveTab("business");
      return false;
    }

    // STORE SETTINGS
    if (!t.primaryColor?.trim()) {
      toast.error("Primary color is required");
      setActiveTab("store");
      return false;
    }

    if (!t.accentColor?.trim()) {
      toast.error("Accent color is required");
      setActiveTab("store");
      return false;
    }

    const hours = normalizeBusinessHours(t.businessHours);

    // Validate that at least one weekday has hours.
    const hasAnyOpenDay = WEEK_DAYS.some(({ key }) => {
      const day = hours[key];

      return day && !day.closed && day.open && day.close;
    });

    if (!hasAnyOpenDay) {
      toast.error("Opening time is required for at least one weekday");
      setActiveTab("store");
      return false;
    }

    if (isStay && (!stayTimes.checkIn || !stayTimes.checkOut)) {
      toast.error("Please set the property check-in and check-out times");
      setActiveTab("store");
      return false;
    }

    // Validate every open day: shift, break and second shift.
    for (const { key, label } of WEEK_DAYS) {
      const day = hours[key];

      if (!day || day.closed) continue;

      if (!day.open || !day.close) {
        toast.error(`Please set both opening and closing time for ${label}`);
        setActiveDay(key);
        setActiveTab("store");
        return false;
      }

      if (toMinutesOfDay(day.close) <= toMinutesOfDay(day.open)) {
        toast.error(`${label}: Closing time must be after opening time`);
        setActiveDay(key);
        setActiveTab("store");
        return false;
      }

      const secondOpen = day.shift2?.open;
      const secondClose = day.shift2?.close;

      // Second shift is optional; when partially set it must be completed.
      if ((secondOpen && !secondClose) || (!secondOpen && secondClose)) {
        toast.error(
          `${label}: Please set both second shift start and end time`,
        );
        setActiveDay(key);
        setActiveTab("store");
        return false;
      }

      if (secondOpen && secondClose) {
        if (toMinutesOfDay(secondClose) <= toMinutesOfDay(secondOpen)) {
          toast.error(`${label}: Second shift end must be after its start`);
          setActiveDay(key);
          setActiveTab("store");
          return false;
        }

        if (toMinutesOfDay(secondOpen) < toMinutesOfDay(day.close)) {
          toast.error(
            `${label}: Second shift must start after the first shift ends`,
          );
          setActiveDay(key);
          setActiveTab("store");
          return false;
        }
      }

      const breakStart = day.break?.start;
      const breakEnd = day.break?.end;

      // Break is optional; when partially set it must be completed.
      if ((breakStart && !breakEnd) || (!breakStart && breakEnd)) {
        toast.error(`${label}: Please set both break start and end time`);
        setActiveDay(key);
        setActiveTab("store");
        return false;
      }

      if (breakStart && breakEnd) {
        if (toMinutesOfDay(breakEnd) <= toMinutesOfDay(breakStart)) {
          toast.error(`${label}: Break end must be after break start`);
          setActiveDay(key);
          setActiveTab("store");
          return false;
        }

        const latestClose =
          secondClose && toMinutesOfDay(secondClose) > toMinutesOfDay(day.close)
            ? secondClose
            : day.close;

        if (
          toMinutesOfDay(breakStart) < toMinutesOfDay(day.open) ||
          toMinutesOfDay(breakEnd) > toMinutesOfDay(latestClose)
        ) {
          toast.error(
            `${label}: Break must be between ${formatTimeShort(day.open)} and ${formatTimeShort(latestClose)} (the final closing time)`,
          );
          setActiveDay(key);
          setActiveTab("store");
          return false;
        }
      }
    }

    // PAYMENTS - UPI can only be switched on with a usable UPI address.
    if (paymentSettings.upi.enabled) {
      if (!paymentSettings.upi.id) {
        toast.error("Enter a UPI ID to collect payments after an order");
        setActiveTab("payments");
        return false;
      }

      if (!isValidUpiId(paymentSettings.upi.id)) {
        toast.error("UPI ID must look like name@bank");
        setActiveTab("payments");
        return false;
      }
    }

    if (paymentSettings.online.enabled && !paymentSettings.upi.enabled) {
      toast.error(
        "Enable UPI payments before turning on Collect payment at checkout",
      );
      setActiveTab("payments");
      return false;
    }

    return true;
  };

  // =========================================================
  // PROFILE VALIDATION
  // =========================================================

  const validateProfile = () => {
    if (!user) {
      toast.error("Profile information is not loaded");
      setActiveTab("profile");
      return false;
    }

    const name = (user.name || user.ownerName || "").trim();

    if (!name) {
      toast.error("Owner name is required");
      setActiveTab("profile");
      return false;
    }

    if (name.length < 2) {
      toast.error("Owner name must contain at least 2 characters");
      setActiveTab("profile");
      return false;
    }

    if (!user.phone?.trim()) {
      toast.error("Personal phone is required");
      setActiveTab("profile");
      return false;
    }

    if (!normalizePhone(user.phone)) {
      toast.error("Enter a valid personal phone number");
      setActiveTab("profile");
      return false;
    }

    return true;
  };

  return { validateBusiness, validateProfile };
}
