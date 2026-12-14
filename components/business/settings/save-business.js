import { toast } from "sonner";
import { normalizePhone } from "@/lib/core/phone";
import { WEEK_DAYS } from "@/lib/business/business-hours";

/* Saving the business settings. */
export function createBusinessSave({
  savingBusiness,
  savingProfile,
  uploading,
  isBusinessDirty,
  validateBusiness,
  t,
  savedSlug,
  checkStorefrontSlug,
  setActiveTab,
  setSavingBusiness,
  deliverySettings,
  returnSettings,
  whatsappSettings,
  isStay,
  stayTimes,
  normalizedHours,
  setT,
  setSavedTenant,
  setSavedSlug,
}) {
  // =========================================================
  // SAVE BUSINESS
  // =========================================================

  const saveBusiness = async () => {
    if (savingBusiness || savingProfile || uploading !== null) {
      return;
    }

    if (!isBusinessDirty) {
      return;
    }

    if (!validateBusiness()) {
      return;
    }

    /* Only re-check availability when the slug actually changed. Saving other
     * business fields should not announce "Storefront name is available". */
    const slugChanged =
      String(t.slug || "").trim() !== String(savedSlug || "").trim();

    if (slugChanged && !(await checkStorefrontSlug({ silent: true }))) {
      setActiveTab("store");
      return;
    }

    try {
      setSavingBusiness(true);

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        toast.error("Please login again");
        return;
      }

      // Only tenant/business fields are sent here.
      const businessData = {
        slug: t.slug?.trim() || "",
        name: t.name?.trim() || "",
        tagline: t.tagline?.trim() || "",

        whatsappNumber: normalizePhone(t.whatsappNumber),

        phone: normalizePhone(t.phone),

        businessEmail: t.businessEmail?.trim() || "",

        address: t.address?.trim() || "",

        logo: t.logo?.trim() || "",
        banner: t.banner?.trim() || "",

        socialLinks: {
          ...(t.socialLinks || {}),
        },

        primaryColor: t.primaryColor?.trim() || "",

        accentColor: t.accentColor?.trim() || "",

        deliveryFee: Number(t.deliveryFee ?? 0),

        minOrder: Number(t.minOrder ?? 0),

        prepTimeMins: Number(t.prepTimeMins ?? 0),

        /*
         * Verification mode, delivery radius, free radius, per-km fee,
         * out-of-range rule and PIN-code whitelist. Sanitized to the
         * canonical shape server-side. See lib/orders/delivery.js.
         */
        deliverySettings: {
          ...deliverySettings,
        },

        /*
         * Store pinpoint used to measure the delivery radius. Rebuilt from
         * validated coordinates server-side.
         */
        location: t.location || null,

        /*
         * Per-industry storefront display overrides (diet/gender markers).
         * Sanitized to the known booleans server-side.
         */
        storefrontSettings: {
          ...(t.storefrontSettings || {}),
        },

        /*
         * Order types for the POS register and storefront cart (Dine-in /
         * Pickup / Delivery). Sanitized to a non-empty subset server-side.
         * Absent when untouched, so the business type's defaults stay in
         * charge.
         */
        ...(t.posSettings ? { posSettings: t.posSettings } : {}),

        /*
         * Return policy (enabled / window / text). Sanitized to the canonical
         * shape server-side. See lib/business/return-settings.js.
         */
        returnSettings: {
          ...returnSettings,
        },

        /*
         * Checkout payment preferences (COD on/off + note, UPI ID for
         * post-order payments). Sanitized to the canonical shape server-side.
         * See lib/payments/payment-settings.js.
         */
        paymentSettings: {
          ...(t.paymentSettings || {}),
        },

        /*
         * Cart WhatsApp options (enquiry button + message, auto-redirect after
         * an order). Sanitized to the canonical shape server-side. See
         * lib/messaging/whatsapp-settings.js.
         */
        whatsappSettings: {
          ...whatsappSettings,
        },

        /*
         * Status workflow overrides (canonical keys, custom labels, hidden
         * steps). Sanitized to the canonical shape server-side. Absent when
         * untouched, so the template defaults stay in charge. See
         * lib/orders/order-status-config.js.
         */
        ...(t.orderStatusSettings
          ? { orderStatusSettings: t.orderStatusSettings }
          : {}),

        /*
         * Persist normalized per-day hours (shift, break, second shift and
         * closed flag) so the storefront can resolve each weekday's
         * schedule reliably.
         */
        businessHours: WEEK_DAYS.reduce((acc, { key }) => {
          if (isStay) {
            acc.checkIn = stayTimes.checkIn;
            acc.checkOut = stayTimes.checkOut;
          }

          const day = normalizedHours[key];

          if (!day) return acc;

          if (day.closed) {
            acc[key] = { closed: true };

            return acc;
          }

          acc[key] = {
            open: day.open,
            close: day.close,
            ...(day.break?.start && day.break?.end
              ? { break: { start: day.break.start, end: day.break.end } }
              : {}),
            ...(day.shift2?.open && day.shift2?.close
              ? { shift2: { open: day.shift2.open, close: day.shift2.close } }
              : {}),
          };

          return acc;
        }, {}),
      };

      const res = await fetch("/api/business/tenant", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(businessData),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Failed to save business settings");
      }

      // If API returns updated tenant, use it.
      if (data.tenant) {
        setT(data.tenant);
        setSavedTenant(data.tenant);
        setSavedSlug(data.tenant.slug || businessData.slug);
      } else {
        setSavedTenant(t);
        setSavedSlug(businessData.slug);
      }

      toast.success("Business settings saved successfully");
    } catch (error) {
      console.error("Save business error:", error);

      toast.error(error.message || "Failed to save business settings");
    } finally {
      setSavingBusiness(false);
    }
  };

  return { saveBusiness };
}
