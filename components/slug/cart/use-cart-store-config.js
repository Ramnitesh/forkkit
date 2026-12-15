"use client";

import { useState, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { isServiceTemplate } from "@/lib/catalog/product-types";
import { resolveTeamSettings } from "@/lib/business/team-settings";
import { supportsScheduling } from "@/lib/business/business-capabilities";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { resolvePaymentSettings } from "@/lib/payments/payment-settings";
import { getReadableColor } from "@/lib/utils";
import { resolveWhatsappSettings } from "@/lib/messaging/whatsapp-settings";
import { resolveReturnSettings } from "@/lib/business/return-settings";
import { getStorefrontOrderModes } from "@/lib/pos/industry-config";

/* The store, its staff, and every checkout option derived from its settings. */
export function useCartStoreConfig({ setMode, slug, setForm }) {
  const [tenant, setTenantData] = useState(null);

  /* Staff offered only when Team & Staff turns the preference on. */
  const [staffList, setStaffList] = useState([]);

  /*
   * Service businesses (salon, spa, pet grooming) take appointments rather
   * than deliveries.
   */
  const isSalon = isServiceTemplate(tenant?.template);

  /*
   * The staff picker is for product orders only. Service stores book through
   * the dedicated booking page, which owns its own appointment staff picker.
   */
  const showStaffPreference =
    !isSalon && resolveTeamSettings(tenant).showStaffPreference;

  /*
   * Food-order stores offer an optional pickup/delivery time, while service
   * stores use the picker for appointments. See supportsScheduling.
   */
  const canSchedule = supportsScheduling(tenant?.template);

  /*
   * Whether to mark a line as Veg/Non-Veg or Men/Women is an
   * industry-level decision. See lib/storefront/storefront-settings.js.
   */
  const productLabel = resolveProductLabel(tenant || {});

  /*
   * Checkout payment options the business has enabled. COD is opt-in per
   * tenant; when it is off the cart never shows the choice and the order
   * keeps the default "whatsapp" method.
   */
  const paymentSettings = useMemo(
    () => resolvePaymentSettings(tenant || {}),
    [tenant],
  );

  const cod = paymentSettings.cod;

  const online = paymentSettings.online;

  const upi = paymentSettings.upi;

  const storeUpiReady = Boolean(upi.enabled && upi.id);

  /*
   * Checkout chrome follows the tenant's brand, with a violet fallback that
   * matches the boutique layout. Inline styles are deliberate: the storefront
   * theme is runtime data, not a Tailwind class known at build time.
   */
  const brandColor = tenant?.primaryColor || "#7c3aed";

  const brandTextColor = getReadableColor(brandColor);

  const brandSolidStyle = {
    backgroundColor: brandColor,
    borderColor: brandColor,
    color: brandTextColor,
  };

  const brandSoftStyle = {
    backgroundColor: `${brandColor}12`,
    borderColor: `${brandColor}70`,
    color: brandColor,
  };

  /*
   * Cart WhatsApp options from Settings -> Cart & checkout. The enquiry button is a
   * separate, order-free action; `redirectToWhatsApp` only controls whether
   * the order flow also opens WhatsApp once the order exists.
   */
  const whatsappSettings = useMemo(
    () => resolveWhatsappSettings(tenant || {}),
    [tenant],
  );

  /*
   * The checkout trust strip advertises returns only for stores that actually
   * accept them in Settings. The public tenant payload carries this object.
   */
  const returnSettings = useMemo(
    () => resolveReturnSettings(tenant || {}),
    [tenant],
  );

  /*
   * Storefront checkout follows the same order types the tenant selected in
   * Settings -> Orders & delivery. Businesses that have never opened that setting keep
   * the long-standing pickup/delivery checkout; once a subset is saved the
   * cart only offers those modes.
   */
  const storefrontModes = useMemo(
    () => getStorefrontOrderModes(tenant || {}),
    [tenant],
  );

  /*
   * Pickup stays the default whenever the store offers it, so enabling
   * additional modes does not silently move every existing cart onto a new
   * default. Stores that only offer delivery/dine-in use their first mode.
   */
  const defaultStorefrontMode = storefrontModes.includes("pickup")
    ? "pickup"
    : storefrontModes[0] || "pickup";

  const orderConfig = isSalon
    ? {
        modes: storefrontModes,
        defaultMode: defaultStorefrontMode,
        labels: {
          appointment: "Appointment",
        },
        icons: {
          appointment: "📅",
        },
        showDelivery: false,
        showTable: false,
        showDeliveryFee: false,
        showAddress: false,
        submitLabel: "Book Now",
      }
    : {
        modes: storefrontModes,
        defaultMode: defaultStorefrontMode,
        labels: {
          "dine-in": "Dine-in",
          pickup: "Pickup",
          delivery: "Delivery",
        },
        icons: {
          "dine-in": "🍽️",
          pickup: "🏪",
          delivery: "🚚",
        },
        showDelivery: storefrontModes.includes("delivery"),
        showTable: storefrontModes.includes("dine-in"),
        showDeliveryFee: storefrontModes.includes("delivery"),
        showAddress: storefrontModes.includes("delivery"),
        submitLabel: "Order Now",
      };

  /*
   * Keep the selected mode valid when the tenant's configured order types
   * arrive (or differ from the previous store). Without this a cart saved on
   * "pickup" would submit pickup even when the store no longer offers it.
   * Waiting for the tenant also lets a restored mode survive the first render:
   * the default mode list before the tenant loads may not include it yet.
   */
  useEffect(() => {
    if (!tenant) return;

    setMode((current) =>
      storefrontModes.includes(current) ? current : defaultStorefrontMode,
    );
  }, [tenant, defaultStorefrontMode, storefrontModes]);

  useEffect(() => {
    if (!slug) return;

    const loadTenant = async () => {
      try {
        const response = await fetch(`/api/tenant/${slug}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok || !data?.tenant) {
          throw new Error(data?.error || "Tenant not found");
        }
        setTenantData(data.tenant);
      } catch (error) {
        console.error("Error fetching tenant data:", error);
        toast.error("Failed to load store");
      }
    };

    loadTenant();
  }, [slug]);

  /*
   * Staff for the product-checkout preference. Skipped entirely while the
   * setting is off or the store takes appointments, so no staff list is
   * fetched for a picker that cannot be seen.
   */
  useEffect(() => {
    /*
     * Do not clear a restored staff preference before the tenant (and its
     * Team & Staff setting) has loaded.
     */
    if (!tenant) return;

    if (!slug || !showStaffPreference) {
      setStaffList([]);
      setForm((prev) => (prev.staffId ? { ...prev, staffId: "" } : prev));

      return;
    }

    let cancelled = false;

    fetch(`/api/tenant/${encodeURIComponent(slug)}/staff`)
      .then((r) => (r.ok ? r.json() : { staff: [] }))
      .then((result) => {
        if (!cancelled) setStaffList(result?.staff || []);
      })
      .catch(() => {
        if (!cancelled) setStaffList([]);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, showStaffPreference, tenant]);

  return {
    tenant,
    staffList,
    isSalon,
    showStaffPreference,
    canSchedule,
    productLabel,
    cod,
    online,
    upi,
    storeUpiReady,
    brandColor,
    brandSolidStyle,
    brandSoftStyle,
    whatsappSettings,
    returnSettings,
    storefrontModes,
    orderConfig,
  };
}
