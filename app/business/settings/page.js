"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import {
  Building2,
  Loader2,
  Store,
  Settings,
  User,
  Check,
  Eye,
  Lock,
  LayoutTemplate,
  CreditCard,
  ListOrdered,
  ChevronDown,
  LocateFixed,
  MapPin,
} from "lucide-react";
import { getTemplateForIndustry, getTemplateLabel } from "@/lib/templates";
import {
  getIndustriesByGroup,
  getIndustryGroup as getIndustryGroupBySlug,
} from "@/lib/industry-setup";
import { getIndustry } from "@/lib/industries";
import { getTenantUrl } from "@/lib/navigation";
import { normalizePhone } from "@/lib/phone";
import { getCurrentLocation, getLocationErrorMessage } from "@/lib/utils";
import DeliveryLocationPicker from "@/components/slug/common/delivery-location-picker";
import { requestLoginOtp } from "@/lib/phone-auth";
import {
  ALL_DAY_CLOSE,
  ALL_DAY_OPEN,
  isAllDayHours,
  normalizeBusinessHours,
  normalizeStayTime,
  resolveStayTimes,
  formatTimeShort,
  WEEK_DAYS,
} from "@/lib/business-hours";
import { isStayBusiness } from "@/lib/stay-details";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getStorefrontNature,
  resolveProductLabel,
  storefrontShowsVariantPriceDelta,
} from "@/lib/storefront-settings";
import {
  DEFAULT_INVOICE_WHATSAPP_MESSAGE,
  formatInvoiceWhatsAppMessage,
  isValidUpiId,
  QR_SCAN_MINIMUM,
  resolvePaymentSettings,
} from "@/lib/payment-settings";
import {
  DEFAULT_ENQUIRY_WHATSAPP_MESSAGE,
  formatEnquiryWhatsAppMessage,
  resolveWhatsappSettings,
} from "@/lib/whatsapp-settings";
import { resolveReturnSettings } from "@/lib/return-settings";
import { getPosConfig } from "@/lib/pos/industry-config";
import {
  POS_FULFILLMENT_MODES,
  resolvePosModes,
  resolveStatusOnPaymentSetting,
} from "@/lib/pos-settings";
import {
  CUSTOM_STATUS_PREFIX,
  hasBookingWorkflow,
  resolveOrderStatusSettings,
  statusOptionsForKind,
  withCurrentStatusOption,
} from "@/lib/order-status-config";
import {
  getTenantCoordinates,
  normalizeTenantLocation,
  resolveDeliverySettings,
  resolveDeliveryVerificationMode,
} from "@/lib/delivery";

const Required = () => <span className="ml-1 text-danger">*</span>;

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

function SettingsTimeInput({
  value,
  className = "",
  inputClassName = "",
  ...props
}) {
  const isEmpty = !value;

  return (
    <div className={`relative w-full min-w-0 max-w-full ${className}`}>
      {isEmpty && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1.5 z-10 flex items-center text-base text-slate-400 sm:left-3 sm:text-sm"
        >
          --:-- --
        </span>
      )}
      <Input
        {...props}
        type="time"
        value={value || ""}
        className={`settings-time-input h-9 min-w-0 max-w-full px-1.5 py-1 text-base sm:h-10 sm:px-3 sm:py-2 sm:text-sm ${isEmpty ? "settings-time-input-empty text-transparent" : ""} ${inputClassName}`}
      />
    </div>
  );
}

const POS_MODE_OPTIONS = [
  {
    id: "dine-in",
    label: "Dine-in",
    description: "Serve the order at a table or in the store.",
  },
  {
    id: "pickup",
    label: "Pickup",
    description: "The customer collects the order themselves.",
  },
  {
    id: "delivery",
    label: "Delivery",
    description: "Send the order to the customer's address.",
  },
];

const toMinutesOfDay = (time) => {
  const [hours, minutes] = String(time || "")
    .split(":")
    .map(Number);

  return (hours || 0) * 60 + (minutes || 0);
};

export default function BusinessSettings() {
  const [t, setT] = useState(null);
  const [user, setUser] = useState(null);
  const [savedTenant, setSavedTenant] = useState(null);
  const [savedUser, setSavedUser] = useState(null);
  const initialTabRef = useRef(null);

  const [uploading, setUploading] = useState(null);

  const [savingBusiness, setSavingBusiness] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [slugChecking, setSlugChecking] = useState(false);
  const [slugAvailable, setSlugAvailable] = useState(null);
  const [slugError, setSlugError] = useState("");
  const [slugLocked, setSlugLocked] = useState(true);
  const [savedSlug, setSavedSlug] = useState("");
  const slugCheckSeqRef = useRef(0);
  const slugInputRef = useRef(null);
  const checkStorefrontSlugRef = useRef(null);

  const [activeTab, setActiveTab] = useState("business");

  /* OTP-backed mobile change in the Profile tab. The normal profile save no
   * longer writes `phone`; it can only be changed through this flow. */
  const [phoneChangeOpen, setPhoneChangeOpen] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpSeconds, setPhoneOtpSeconds] = useState(0);
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false);
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);

  /* Capturing the store pinpoint for the delivery radius. */
  const [locatingStore, setLocatingStore] = useState(false);

  /* Raw text for the optional serviceable-PIN-code list, so commas survive. */
  const [deliveryPincodeDraft, setDeliveryPincodeDraft] = useState("");

  /* Compact collapsible areas on the Payments tab. */
  const [paymentsAdvancedOpen, setPaymentsAdvancedOpen] = useState(false);
  const [invoiceMessageOpen, setInvoiceMessageOpen] = useState(false);
  const [orderTypesOpen, setOrderTypesOpen] = useState(true);
  const [productConfigurationOpen, setProductConfigurationOpen] =
    useState(true);
  const [weeklyHoursOpen, setWeeklyHoursOpen] = useState(true);

  // Weekday currently selected in the compact hours tab bar.
  const [activeDay, setActiveDay] = useState("monday");

  /*
   * Times a day had before it was switched to 24 hours, kept only in the
   * browser so turning the toggle back off restores what was there rather
   * than leaving an empty (and unsavable) shift.
   */
  const [hoursBeforeAllDay, setHoursBeforeAllDay] = useState({});

  /*
   * Label drafts for the Statuses tab. The resolver restores a canonical
   * label for an empty or whitespace-only value, which makes it impossible
   * to clear a field and type a new one. Keep the raw keystrokes locally
   * while editing and let the resolver take over again on blur / save.
   */
  const [statusLabelDrafts, setStatusLabelDrafts] = useState({});

  /*
   * Hotels publish one check-in and one check-out time for the whole
   * property. They live next to the weekly hours but are not weekday keys.
   */
  const isStay = isStayBusiness(t || {});

  /*
   * Per-industry storefront display (Veg/Non-Veg for food, Men/Women for
   * beauty). The switches write `storefrontSettings`; unset keys fall back
   * to the per-industry default. See lib/storefront-settings.js.
   */
  const storefrontNature = getStorefrontNature(t || {});

  /*
   * Product label: one visible/hidden toggle plus the two custom option
   * names (the storefront filter always offers an "All" chip besides
   * them). Resolved through the same helper the storefront uses, so an
   * unset value reads with the business type's signup defaults.
   */
  const productLabel = resolveProductLabel(t || {});

  /*
   * Order types (POS register + storefront cart). Resolve the business type's
   * defaults first (with no stored override) so the editor only offers modes
   * this business can actually support, then expose the tenant's saved subset.
   */
  const posModeDefaults = useMemo(
    () => getPosConfig({ ...(t || {}), posSettings: null }),
    [t?.template, t?.industry],
  );

  const posModeOptions = useMemo(() => {
    if (!posModeDefaults?.showModes) return [];

    const supported = new Set(posModeDefaults.modes || []);

    return POS_MODE_OPTIONS.filter(
      (option) =>
        POS_FULFILLMENT_MODES.includes(option.id) && supported.has(option.id),
    );
  }, [posModeDefaults]);

  /*
   * The preparation estimate drives food order timings (pickup, delivery,
   * dine-in). Use the tenant's industry when it is set - a legacy store can
   * still be on the default food template - and only fall back to the POS
   * template group otherwise. Salons, retail, lodging and other service
   * businesses never see the field, even if their POS exposes order-type
   * switches.
   */
  const industrySlug = String(t?.industry || "").trim().toLowerCase();
  const industryGroup = industrySlug
    ? getIndustryGroupBySlug(industrySlug)
    : null;
  const showPrepTime =
    industryGroup === "food" ||
    (!industryGroup && posModeDefaults?.group === "food-beverage");

  const statusConfig = resolveOrderStatusSettings(t || {});

  const selectedPosModes = resolvePosModes(
    t || {},
    posModeOptions.map((option) => option.id),
  );
  const statusOnPayment = resolveStatusOnPaymentSetting(t || {}, statusConfig);

  /*
   * Payment status options are the exact order workflow shown in the Statuses
   * tab, with "keep" prepended. Renaming, hiding, reordering or adding a step
   * there changes this dropdown too.
   */
  const paymentStatusOptions = withCurrentStatusOption(
    [
      { value: "keep", label: "Keep current status" },
      ...(statusOptionsForKind(statusConfig, "orders") || [])
        .filter((option) => option.value !== "cancelled")
        .map((option) => ({
          value: option.value,
          label: `Move to ${option.label}`,
        })),
    ],
    statusConfig,
    "orders",
    statusOnPayment,
  );

  const savePosSettings = (patch) =>
    setBusinessField("posSettings", {
      ...(t?.posSettings || {}),
      modes: selectedPosModes,
      ...patch,
    });

  const togglePosMode = (mode, enabled) => {
    const allowed = posModeOptions.map((option) => option.id);
    const next = allowed.filter((candidate) =>
      candidate === mode ? enabled : selectedPosModes.includes(candidate),
    );

    if (!next.length) return;

    savePosSettings({ modes: next });
  };

  const setProductLabel = (patch) =>
    setBusinessField("storefrontSettings", {
      ...(t?.storefrontSettings || {}),
      productLabel: {
        enabled: productLabel.enabled,
        labels: productLabel.labels,
        ...patch,
      },
    });

  /* Other storefront display flags share the same persisted object. */
  const setStorefrontSetting = (patch) =>
    setBusinessField("storefrontSettings", {
      ...(t?.storefrontSettings || {}),
      ...patch,
    });

  /*
   * Checkout payment preferences. Resolved through the same helper the
   * storefront uses, so an unset value reads as "COD off" on both sides and
   * this form never promises an option checkout would refuse.
   */
  const paymentSettings = resolvePaymentSettings(t || {});

  /*
   * Order Now payment is only offered on the store's own UPI rail. It cannot be
   * switched on until UPI is enabled with a usable ID.
   */
  const upiReadyForPayment =
    paymentSettings.upi.enabled && isValidUpiId(paymentSettings.upi.id);
  const upiIdMissing =
    paymentSettings.upi.enabled && !String(paymentSettings.upi.id || "").trim();
  const upiIdInvalid =
    paymentSettings.upi.enabled &&
    !upiIdMissing &&
    !isValidUpiId(paymentSettings.upi.id);

  /*
   * All payment switches go through one functional updater. Two changes made in
   * the same tick (turning UPI off and with it Order Now payment) must compose
   * against the latest state, not overwrite each other with a stale snapshot.
   */
  const patchPaymentSettings = (patcher) =>
    setT((prev) => ({
      ...(prev || {}),
      paymentSettings: {
        ...(prev?.paymentSettings || {}),
        ...patcher(resolvePaymentSettings(prev || {})),
      },
    }));

  const setCod = (patch) =>
    patchPaymentSettings((settings) => ({
      ...settings,
      cod: { ...settings.cod, ...patch },
    }));

  const setUpi = (patch) =>
    patchPaymentSettings((settings) => ({
      ...settings,
      upi: { ...settings.upi, ...patch },
    }));

  const setOnline = (patch) =>
    patchPaymentSettings((settings) => ({
      ...settings,
      online: { ...settings.online, ...patch },
    }));

  const setInvoiceMessage = (invoiceMessage) =>
    patchPaymentSettings((settings) => ({ ...settings, invoiceMessage }));

  /*
   * Cart WhatsApp options, resolved through the same helper the storefront
   * uses so a store that never opened this setting sees the documented
   * defaults (enquiry off, auto-redirect on) here and in the cart.
   */
  const whatsappSettings = resolveWhatsappSettings(t || {});

  const setWhatsappSettings = (patch) =>
    setBusinessField("whatsappSettings", {
      ...whatsappSettings,
      ...patch,
    });

  const setEnquirySettings = (patch) =>
    setWhatsappSettings({
      enquiry: { ...whatsappSettings.enquiry, ...patch },
    });

  const setAfterOrderSettings = (patch) =>
    setWhatsappSettings({
      afterOrder: { ...whatsappSettings.afterOrder, ...patch },
    });

  const workflows = [
    {
      kind: "orders",
      title: "Order workflow",
      note: "Pickup, delivery and dine-in records.",
    },
    ...(hasBookingWorkflow(t?.template)
      ? [
          {
            kind: "bookings",
            title: "Booking workflow",
            note: "Bookings, appointments and reservations.",
          },
        ]
      : []),
  ];

  const writeStatusConfig = (kind, rows) =>
    /*
     * Writes only the kind being edited over the STORED settings, never the
     * resolved config - baking resolved template defaults into the row would
     * stop them following a later change to the business type.
     */
    setBusinessField("orderStatusSettings", {
      ...(t?.orderStatusSettings || {}),
      [kind]: rows,
    });

  const renameStep = (kind, key, label) =>
    writeStatusConfig(
      kind,
      (statusConfig[kind] || []).map((row) =>
        row.key === key ? { ...row, label } : row,
      ),
    );

  const statusLabelDraftKey = (kind, key) => `${kind}:${key}`;

  const statusLabelValue = (kind, row) =>
    statusLabelDrafts[statusLabelDraftKey(kind, row.key)] ?? row.label;

  const updateStatusLabelDraft = (kind, key, value) =>
    setStatusLabelDrafts((prev) => ({
      ...prev,
      [statusLabelDraftKey(kind, key)]: value,
    }));

  const clearStatusLabelDraft = (kind, key) =>
    setStatusLabelDrafts((prev) => {
      const next = { ...prev };

      delete next[statusLabelDraftKey(kind, key)];

      return next;
    });

  const moveStep = (kind, index, direction) => {
    const rows = [...(statusConfig[kind] || [])];
    const target = index + direction;

    if (target < 0 || target >= rows.length) return;

    [rows[index], rows[target]] = [rows[target], rows[index]];

    writeStatusConfig(kind, rows);
  };

  const toggleStep = (kind, index, enabled) =>
    writeStatusConfig(
      kind,
      (statusConfig[kind] || []).map((row, i) =>
        i === index ? { ...row, enabled } : row,
      ),
    );

  /*
   * Owner-added steps are stored in the same workflow list as the built-in
   * steps. They get a `custom_*` key so every consumer can validate and render
   * them as real statuses instead of a one-off label in this screen.
   */
  const addStep = (kind) => {
    const rows = statusConfig[kind] || [];
    const base = `${CUSTOM_STATUS_PREFIX}${kind === "bookings" ? "booking_status" : "order_status"}`;
    let key = base;
    let suffix = 2;

    while (rows.some((row) => row.key === key)) {
      key = `${base}_${suffix}`;
      suffix += 1;
    }

    writeStatusConfig(kind, [
      ...rows,
      {
        key,
        label: kind === "bookings" ? "New booking status" : "New status",
        enabled: true,
        custom: true,
      },
    ]);
  };

  const removeStep = (kind, index) => {
    const row = (statusConfig[kind] || [])[index];

    if (!row?.custom) return;

    writeStatusConfig(
      kind,
      (statusConfig[kind] || []).filter((_, i) => i !== index),
    );
  };

  const resetWorkflow = (kind) => {
    /*
     * Reset REMOVES the stored override for the kind rather than writing the
     * resolved list back, so the kind follows the template's defaults again
     * from then on.
     */
    const stored = { ...(t?.orderStatusSettings || {}) };

    delete stored[kind];

    setStatusLabelDrafts({});
    setBusinessField("orderStatusSettings", stored);
  };

  /*
   * Return policy. Resolved through the shared helper so the form and the
   * storefront agree on the defaults, and so a partially-written value is
   * completed rather than sent half-formed.
   */
  const returnSettings = resolveReturnSettings(t || {});

  const setReturnSettings = (patch) =>
    setBusinessField("returnSettings", { ...returnSettings, ...patch });

  /*
   * Delivery area & distance pricing. Resolved through the shared helper so
   * the settings form, the cart and the checkout API all read the same shape.
   */
  const deliverySettings = resolveDeliverySettings(t || {});

  const resolvedVerificationMode = resolveDeliveryVerificationMode(
    t || {},
    deliverySettings,
  );

  const setDeliverySettings = (patch) =>
    setBusinessField("deliverySettings", {
      ...deliverySettings,
      ...patch,
    });

  const storeCoordinates = getTenantCoordinates(t || {});

  const storeLocationAddress = String(t?.location?.address || t?.address || "");

  const [storeLocationPickerOpen, setStoreLocationPickerOpen] = useState(false);
  const [addressLocationPickerOpen, setAddressLocationPickerOpen] =
    useState(false);
  const [storeSelectedLocation, setStoreSelectedLocation] = useState(null); // { latitude, longitude, address }

  /*
   * The business address and the store pinpoint describe the same place.
   * Keep the human-readable address on both so the Business and Store tabs
   * never disagree; coordinates are only added when the owner captures a
   * location or picks one on the map.
   */
  const setStoreAddress = (address) => {
    const nextAddress = String(address ?? "");

    setT((prev) => ({
      ...(prev || {}),
      address: nextAddress,
      ...(prev?.location
        ? { location: { ...prev.location, address: nextAddress } }
        : {}),
    }));
  };

  const setStoreCoordinates = (coords, address) => {
    const nextAddress = String(address || "").trim().slice(0, 150);

    setT((prev) => {
      const syncedAddress = nextAddress || String(prev?.address || "");

      return {
        ...(prev || {}),
        ...(nextAddress ? { address: nextAddress } : {}),
        location: normalizeTenantLocation(
          { ...coords, address: syncedAddress },
          syncedAddress,
        ),
      };
    });
  };

  const captureStoreLocation = async () => {
    try {
      setLocatingStore(true);

      const location = await getCurrentLocation();

      if (location) {
        setStoreCoordinates(location, location.address);
        toast.success(
          location.address
            ? "Address filled from your current location"
            : "Store location captured",
        );
      }
    } catch (error) {
      console.error("Failed to capture store location:", error);
      const msg = getLocationErrorMessage(error);
      toast.error("Couldn’t capture store location", {
        description: msg,
        duration: 8000,
      });
    } finally {
      setLocatingStore(false);
    }
  };

  /*
   * Per-day business hours normalized for display. Legacy flat
   * `businessHours` data is seeded into every weekday automatically.
   */
  const normalizedHours = useMemo(
    () => normalizeBusinessHours(t?.businessHours),
    [t?.businessHours],
  );

  const stayTimes = useMemo(
    () => resolveStayTimes(t?.businessHours),
    [t?.businessHours],
  );

  /*
   * Legacy tenants store 10-digit numbers while PhoneInput emits E.164, so
   * compare canonical values when linking the two contact fields.
   */
  const samePhoneAndWhatsapp =
    Boolean(t?.whatsappNumber) &&
    normalizePhone(t.phone) === normalizePhone(t.whatsappNumber);

  /* Capture the requested tab before the URL-sync effect can rewrite it. */
  useEffect(() => {
    if (typeof window === "undefined") return;

    initialTabRef.current = new URLSearchParams(window.location.search).get(
      "tab",
    );
  }, []);

  // =========================================================
  // LOAD BUSINESS + USER
  // =========================================================

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        if (!token) {
          toast.error("Please login again");
          return;
        }

        const res = await fetch("/api/business/me", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.error || "Failed to load settings");
        }

        setT(data.tenant || null);
        setSavedTenant(data.tenant || null);
        setSavedSlug(data.tenant?.slug || "");
        /* Saved links start read-only (Edit button); only open the editor
         * when the business does not have a storefront slug yet. */
        setSlugLocked(Boolean(data.tenant?.slug));
        setUser(data.user || null);
        setSavedUser(data.user || null);

        /*
         * Only the owner manages tenant-wide settings. Every other role
         * (manager, staff) lands on the profile tab, which is all they
         * may edit here. A `?tab=` value restores the last selected tab on
         * refresh when that role is allowed to open it.
         */
        const canManage = ["owner", "super_admin"].includes(
          String(data.user?.role || "").toLowerCase(),
        );
        const allowedTabs = canManage
          ? ["business", "store", "payments", "statuses", "profile"]
          : ["profile"];
        const requestedTab = initialTabRef.current;

        setActiveTab(
          allowedTabs.includes(requestedTab)
            ? requestedTab
            : canManage
              ? "business"
              : "profile",
        );
      } catch (error) {
        console.error("Load settings error:", error);

        toast.error(error.message || "Failed to load settings");
      }
    };

    loadSettings();
  }, []);

  /* Seed the editable PIN-code text when the saved tenant (re)loads. */
  useEffect(() => {
    if (!savedTenant?.id) return;

    setDeliveryPincodeDraft(
      resolveDeliverySettings(savedTenant).servicePincodes.join(", "),
    );
  }, [savedTenant]);

  useEffect(() => {
    if (!phoneOtpSent || phoneOtpSeconds <= 0) return undefined;

    const timer = setTimeout(() => {
      setPhoneOtpSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [phoneOtpSent, phoneOtpSeconds]);

  /* Keep the selected tab in the URL so a refresh reopens the same tab. */
  useEffect(() => {
    if (!t || typeof window === "undefined") return;

    const url = new URL(window.location.href);

    if (url.searchParams.get("tab") !== activeTab) {
      url.searchParams.set("tab", activeTab);
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, [t, activeTab]);

  // =========================================================
  // BUSINESS SETTER
  // =========================================================

  const setBusinessField = (key, value) => {
    setT((prev) => ({
      ...(prev || {}),
      [key]: value,
    }));
  };

  /*
   * Patch a single weekday's raw businessHours entry. Days that only exist
   * via the legacy flat seed are written back first so partial edits don't
   * drop their open/close values.
   */
  const updateDayHours = (key, patch) => {
    const normalized = normalizedHours[key] || {};

    const raw = t?.businessHours?.[key];

    const seed =
      raw && typeof raw === "object"
        ? raw
        : normalized.open || normalized.close
          ? { open: normalized.open, close: normalized.close }
          : {};

    setBusinessField("businessHours", {
      ...(t?.businessHours || {}),
      [key]: {
        ...seed,
        ...patch,
      },
    });
  };

  /*
   * Property-wide stay times. Kept at the top level of businessHours so the
   * per-day slot engine continues to read only monday..sunday.
   */
  const updateStayTime = (key, value) => {
    const time = normalizeStayTime(
      value,
      key === "checkIn" ? stayTimes.checkIn : stayTimes.checkOut,
    );

    setBusinessField("businessHours", {
      ...(t?.businessHours || {}),
      [key]: time,
    });
  };

  /*
   * 24 hours is stored in the same shape every other consumer already
   * understands: 00:00-23:59 with no break or second shift. The previous
   * schedule is remembered client-side so the toggle can be undone neatly.
   */
  const setDayAllDay = (key, enabled) => {
    const day = normalizedHours[key] || {};

    if (enabled) {
      setHoursBeforeAllDay((prev) => ({
        ...prev,
        [key]: {
          closed: day.closed,
          open: day.open || "",
          close: day.close || "",
          break: day.break || null,
          shift2: day.shift2 || null,
        },
      }));

      updateDayHours(key, {
        closed: false,
        open: ALL_DAY_OPEN,
        close: ALL_DAY_CLOSE,
        break: null,
        shift2: null,
      });

      return;
    }

    const previous = hoursBeforeAllDay[key];

    updateDayHours(
      key,
      previous
        ? {
            closed: previous.closed,
            open: previous.open,
            close: previous.close,
            break: previous.break,
            shift2: previous.shift2,
          }
        : { open: "09:00", close: "18:00", break: null, shift2: null },
    );
  };

  /*
   * Copy the selected day's schedule (shift, break, extra shift or closed)
   * onto every weekday.
   */
  const applyHoursToAllDays = () => {
    const source = normalizedHours[activeDay];

    if (!source) return;

    const template = source.closed
      ? { closed: true }
      : {
          open: source.open,
          close: source.close,
          ...(source.break?.start && source.break?.end
            ? { break: { start: source.break.start, end: source.break.end } }
            : {}),
          ...(source.shift2?.open && source.shift2?.close
            ? {
                shift2: {
                  open: source.shift2.open,
                  close: source.shift2.close,
                },
              }
            : {}),
        };

    const next = {
      ...(t?.businessHours || {}),
    };

    for (const { key } of WEEK_DAYS) {
      next[key] = { ...template };
    }

    setBusinessField("businessHours", next);

    toast.success(
      `${WEEK_DAYS.find((d) => d.key === activeDay)?.label || "Schedule"} applied to all days`,
    );
  };

  // =========================================================
  // SOCIAL SETTER
  // =========================================================

  const setSocialField = (key, value) => {
    setT((prev) => ({
      ...(prev || {}),
      socialLinks: {
        ...(prev?.socialLinks || {}),
        [key]: value,
      },
    }));
  };

  // =========================================================
  // USER SETTER
  // =========================================================

  const setUserField = (key, value) => {
    setUser((prev) => ({
      ...(prev || {}),
      [key]: value,
    }));
  };

  const checkStorefrontSlug = async ({
    silent = false,
    slug: slugValue = t?.slug,
  } = {}) => {
    const slug = String(slugValue || "").trim();
    const checkId = ++slugCheckSeqRef.current;

    if (!slug) {
      setSlugAvailable(false);
      setSlugError("Storefront name is required");

      if (!silent) {
        toast.error("Storefront name is required");
      }

      return false;
    }

    if (slug.length < 3) {
      setSlugAvailable(false);
      setSlugError("Use at least 3 characters");

      if (!silent) {
        toast.error("Use at least 3 characters");
      }

      return false;
    }

    setSlugChecking(true);
    setSlugError("");

    try {
      const params = new URLSearchParams({
        slug,
        tenantId: t?.id || "",
      });
      const response = await fetch(`/api/check-slug?${params.toString()}`);
      const data = await response.json().catch(() => ({}));

      if (checkId !== slugCheckSeqRef.current) return false;

      const available = response.ok && data.available === true;
      setSlugAvailable(available);
      setSlugError(
        available ? "" : data.error || "Storefront name is not available",
      );

      if (!available) {
        if (!silent) {
          toast.error(data.error || "Storefront name is not available");
        }

        return false;
      }

      if (!silent) {
        toast.success("Storefront name is available");
      }

      return true;
    } catch (error) {
      if (checkId !== slugCheckSeqRef.current) return false;

      setSlugAvailable(false);
      setSlugError("Unable to check storefront name");

      if (!silent) {
        toast.error("Unable to check storefront name");
      }

      return false;
    } finally {
      if (checkId === slugCheckSeqRef.current) {
        setSlugChecking(false);
      }
    }
  };
  checkStorefrontSlugRef.current = checkStorefrontSlug;

  useEffect(() => {
    const slug = String(t?.slug || "").trim();
    slugCheckSeqRef.current += 1;

    setSlugAvailable(null);
    setSlugError("");

    if (!slug) {
      setSlugChecking(false);
      return undefined;
    }

    if (slug.length < 3) {
      setSlugAvailable(false);
      setSlugError("Use at least 3 characters");
      setSlugChecking(false);
      return undefined;
    }

    const timer = setTimeout(() => {
      checkStorefrontSlugRef.current?.({ silent: true, slug });
    }, 350);

    return () => {
      clearTimeout(timer);
      slugCheckSeqRef.current += 1;
    };
  }, [t?.slug]);

  // =========================================================
  // IMAGE UPLOAD
  // =========================================================

  const uploadImage = async (event, type) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be smaller than 5MB");
      event.target.value = "";
      return;
    }

    try {
      setUploading(type);

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        throw new Error("Please login again");
      }

      const storefrontId = t?._id || t?.id;

      if (!storefrontId) {
        throw new Error("Business ID not found");
      }

      const formData = new FormData();

      formData.append("file", file);
      formData.append("storefrontId", storefrontId);
      formData.append("type", type);
      formData.append("folder", "settings");

      const res = await fetch("/api/business/upload-image", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Image upload failed");
      }

      if (!data.url) {
        throw new Error("Image URL was not returned");
      }

      /*
       * The QR lives on paymentSettings.upi.qr, not on a top-level tenant
       * field like logo/banner, so it needs its own setter.
       */
      if (type === "upiQr") {
        setUpi({ qr: data.url });
      } else {
        setBusinessField(type, data.url);
      }

      toast.success(
        type === "logo"
          ? "Logo uploaded successfully"
          : type === "banner"
            ? "Banner uploaded successfully"
            : "UPI QR code uploaded successfully",
      );
    } catch (error) {
      console.error("Upload error:", error);

      toast.error(error.message || "Image upload failed");
    } finally {
      setUploading(null);
      event.target.value = "";
    }
  };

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
         * canonical shape server-side. See lib/delivery.js.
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
         * shape server-side. See lib/return-settings.js.
         */
        returnSettings: {
          ...returnSettings,
        },

        /*
         * Checkout payment preferences (COD on/off + note, UPI ID for
         * post-order payments). Sanitized to the canonical shape server-side.
         * See lib/payment-settings.js.
         */
        paymentSettings: {
          ...(t.paymentSettings || {}),
        },

        /*
         * Cart WhatsApp options (enquiry button + message, auto-redirect after
         * an order). Sanitized to the canonical shape server-side. See
         * lib/whatsapp-settings.js.
         */
        whatsappSettings: {
          ...whatsappSettings,
        },

        /*
         * Status workflow overrides (canonical keys, custom labels, hidden
         * steps). Sanitized to the canonical shape server-side. Absent when
         * untouched, so the template defaults stay in charge. See
         * lib/order-status-config.js.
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

  // =========================================================
  // LOADING
  // =========================================================

  if (!t) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        {" "}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {" "}
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading settings...{" "}
        </div>{" "}
      </div>
    );
  }

  const isSaving = savingBusiness || savingProfile;

  const isBusy =
    isSaving || uploading !== null || sendingPhoneOtp || verifyingPhoneOtp;
  const slugStatusLabel = slugChecking
    ? "Checking availability"
    : slugAvailable === true
      ? "This subdomain name is available"
      : slugError || undefined;

  /* Save and Discard only become available once the loaded snapshot differs
   * from the current form state. */
  const isBusinessDirty = Boolean(
    t && savedTenant && JSON.stringify(t) !== JSON.stringify(savedTenant),
  );
  const isProfileDirty = Boolean(
    user && savedUser && JSON.stringify(user) !== JSON.stringify(savedUser),
  );

  const discardBusiness = () => {
    if (isBusy || !savedTenant) return;

    setT(savedTenant);
    setSlugAvailable(null);
    toast.success("Changes discarded");
  };

  const discardProfile = () => {
    if (isBusy || !savedUser) return;

    setUser(savedUser);
    toast.success("Changes discarded");
  };

  /*
   * Tenant-wide settings (business, store, payments, statuses) are
   * owner-only. Managers and staff only get their own profile here.
   */
  const canManageBusiness = ["owner", "super_admin"].includes(
    String(user?.role || "").toLowerCase(),
  );
  const canSaveBusiness =
    canManageBusiness &&
    ["business", "store", "payments", "statuses"].includes(activeTab);

  /*
   * Discard sits to the left of Save. On desktop both sit in the tab title
   * row; on phones the fixed bottom bar reuses the same pair.
   */
  const renderBusinessActions = (mobile = false) => (
    <div
      className={`items-center gap-2 ${mobile ? "flex w-full" : "hidden shrink-0 sm:flex"}`}
    >
      <Button
        type="button"
        variant="secondary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[120px]"}
        disabled={!isBusinessDirty || isBusy}
        onClick={discardBusiness}
      >
        Discard
      </Button>

      <Button
        type="button"
        variant="primary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[180px]"}
        disabled={!isBusinessDirty || isBusy}
        onClick={saveBusiness}
      >
        {savingBusiness ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : uploading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Uploading...
          </>
        ) : (
          "Save business settings"
        )}
      </Button>
    </div>
  );

  const renderProfileActions = (mobile = false) => (
    <div
      className={`items-center gap-2 ${mobile ? "flex w-full" : "hidden shrink-0 sm:flex"}`}
    >
      <Button
        type="button"
        variant="secondary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[120px]"}
        disabled={!isProfileDirty || isBusy}
        onClick={discardProfile}
      >
        Discard
      </Button>

      <Button
        type="button"
        variant="primary"
        className={mobile ? "h-11 flex-1" : "sm:min-w-[120px]"}
        disabled={!isProfileDirty || isBusy}
        onClick={saveProfile}
      >
        {savingProfile ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : uploading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Uploading...
          </>
        ) : (
          "Save profile"
        )}
      </Button>
    </div>
  );

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="w-full pb-24 sm:pb-10">
      {/* ================================================= */}
      {/* HEADER */}
      {/* ================================================= */}

      {/* ================================================= */}
      {/* TABS */}
      {/* ================================================= */}

      <div
        className={`sticky top-14 z-20 mb-6 grid gap-1.5 rounded-xl border border-neutral-200 bg-muted/95 p-1 shadow-sm backdrop-blur ${canManageBusiness ? "grid-cols-5 sm:gap-2" : "grid-cols-1"}`}
      >
        {/* BUSINESS */}

        {canManageBusiness && (
          <>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setActiveTab("business")}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "business" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Building2 className="h-4 w-4" />
              <span>Business</span>
            </button>

            {/* STORE */}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setActiveTab("store")}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "store" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Store className="h-4 w-4" />
              <span>Store</span>
            </button>
          </>
        )}

        {canManageBusiness && (
          <>
            {/*
              Payments lives beside the store tabs because what it writes - the
              checkout payment options - is storefront behaviour, not business
              identity. Owner only, like every other tenant setting.
            */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setActiveTab("payments")}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "payments" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <CreditCard className="h-4 w-4" />
              <span>Payments</span>
            </button>
            {/*
              Statuses lives beside the store tabs because what it writes - the
              workflow your team follows on orders and bookings - is operational
              behaviour, like payments. Owner only, like every other tenant
              setting.
            */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setActiveTab("statuses")}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "statuses" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <ListOrdered className="h-4 w-4" />
              <span>Statuses</span>
            </button>
          </>
        )}

        {/* PROFILE stays at the far right of every tab layout. */}

        <button
          type="button"
          disabled={isBusy}
          onClick={() => setActiveTab("profile")}
          className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "profile" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          <User className="h-4 w-4" />
          <span>Profile</span>
        </button>
      </div>

      <div>
        {/* ================================================= */}
        {/* BUSINESS TAB */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "business" && (
          <div>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Business information</h2>

                <p className="mt-1 text-sm text-muted-foreground">
                  Information your customers will see on your storefront.
                </p>
              </div>

              {canSaveBusiness && renderBusinessActions()}
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* BUSINESS TYPE (read-only) */}

              <div className="md:col-span-2">
                <Label>Business type</Label>

                <div className="mt-1.5 flex items-center gap-2 rounded-lg border bg-muted px-3 py-2.5 text-sm font-medium text-foreground">
                  <Store className="h-4 w-4 text-muted-foreground" />
                  {t?.industrySetup?.businessType ||
                    getIndustry(t?.industry)?.label ||
                    getTemplateLabel(t?.template)}
                </div>

                <p className="mt-1 text-xs text-muted-foreground">
                  This is set when your store is created. Contact the platform
                  team to change it.
                </p>
              </div>

              {/* BUSINESS NAME */}

              <div>
                <Label>
                  Business name
                  <Required />
                </Label>

                <Input
                  value={t.name || ""}
                  maxLength={50}
                  disabled={isBusy}
                  onChange={(e) => setBusinessField("name", e.target.value)}
                  placeholder="Your business name"
                  className="mt-1.5"
                />
              </div>

              {/* TAGLINE */}

              <div>
                <Label>Tagline</Label>

                <Input
                  value={t.tagline || ""}
                  maxLength={250}
                  disabled={isBusy}
                  onChange={(e) => setBusinessField("tagline", e.target.value)}
                  placeholder="Fresh food, delivered with love"
                  className="mt-1.5"
                />
              </div>

              {/* WHATSAPP */}

              <div>
                <Label>
                  WhatsApp number
                  <Required />
                </Label>

                <PhoneInput
                  disabled={isBusy}
                  value={t.whatsappNumber || ""}
                  onChange={(value) => {
                    setBusinessField("whatsappNumber", value);

                    if (samePhoneAndWhatsapp) {
                      setBusinessField("phone", value);
                    }
                  }}
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  Include the country calling code for this contact.
                </p>
              </div>

              {/* BUSINESS PHONE */}

              <div>
                <Label>
                  Business phone
                  <Required />
                </Label>

                <PhoneInput
                  disabled={isBusy || samePhoneAndWhatsapp}
                  value={t.phone || ""}
                  onChange={(value) => setBusinessField("phone", value)}
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  Customer-facing business phone.
                </p>

                <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={samePhoneAndWhatsapp}
                    disabled={isBusy || !t.whatsappNumber}
                    onChange={(event) => {
                      if (event.target.checked) {
                        setBusinessField("phone", t.whatsappNumber);
                      } else {
                        setBusinessField("phone", "");
                      }
                    }}
                  />
                  Business phone is same as WhatsApp number
                </label>
              </div>

              {/* BUSINESS EMAIL */}

              <div>
                <Label>Business email</Label>

                <Input
                  type="email"
                  value={t.businessEmail || ""}
                  disabled={isBusy}
                  onChange={(e) =>
                    setBusinessField("businessEmail", e.target.value)
                  }
                  placeholder="business@example.com"
                  className="mt-1.5"
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  Customer-facing email. This is separate from your login email.
                </p>
              </div>

              {/* ADDRESS */}

              <div className="md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>
                    Address
                    <Required />
                  </Label>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy || locatingStore}
                      onClick={captureStoreLocation}
                    >
                      {locatingStore ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3.5 w-3.5" />
                      )}
                      {locatingStore ? "Locating..." : "Use current location"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => setAddressLocationPickerOpen(true)}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Select from map
                    </Button>
                  </div>
                </div>

                <Input
                  value={t.address || ""}
                  maxLength={150}
                  disabled={isBusy}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  placeholder="Outlet address"
                  className="mt-1.5"
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  This is also your store location for delivery-radius checks.
                  {storeCoordinates
                    ? " A map pin is saved."
                    : " Capture it with the buttons above."}
                </p>

                {addressLocationPickerOpen && (
                  <DeliveryLocationPicker
                    initialLocation={storeCoordinates}
                    fallbackCenter={storeCoordinates}
                    onClose={() => setAddressLocationPickerOpen(false)}
                    onSelect={(location) => {
                      setStoreCoordinates(
                        {
                          latitude: Number(location.latitude),
                          longitude: Number(location.longitude),
                        },
                        location.address || "",
                      );
                      setAddressLocationPickerOpen(false);
                    }}
                  />
                )}
              </div>

              {/* INSTAGRAM */}

              <div>
                <Label>Instagram URL</Label>

                <Input
                  value={t.socialLinks?.instagram || ""}
                  maxLength={100}
                  disabled={isBusy}
                  onChange={(e) => setSocialField("instagram", e.target.value)}
                  placeholder="https://instagram.com/yourshop"
                  className="mt-1.5"
                />
              </div>

              {/* FACEBOOK */}

              <div>
                <Label>Facebook URL</Label>

                <Input
                  value={t.socialLinks?.facebook || ""}
                  maxLength={100}
                  disabled={isBusy}
                  onChange={(e) => setSocialField("facebook", e.target.value)}
                  placeholder="https://facebook.com/yourshop"
                  className="mt-1.5"
                />
              </div>

              {/* ================================================= */}
              {/* LOGO */}
              {/* ================================================= */}

              <div className="md:col-span-2">
                <Label>
                  Business logo
                  <Required />
                </Label>

                <div className="mt-2 flex flex-col gap-4 rounded-xl border bg-muted p-4 sm:flex-row">
                  <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-card">
                    {t.logo ? (
                      <img
                        src={t.logo}
                        alt="Business logo"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        No logo
                      </span>
                    )}
                  </div>

                  <div className="flex-1 space-y-3">
                    <Input
                      type="file"
                      accept="image/*"
                      disabled={isBusy || uploading === "logo"}
                      onChange={(e) => uploadImage(e, "logo")}
                    />

                    <Input
                      value={t.logo || ""}
                      maxLength={250}
                      disabled={isBusy}
                      onChange={(e) => setBusinessField("logo", e.target.value)}
                      placeholder="Paste business logo URL"
                    />

                    {uploading === "logo" && (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading logo...
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* ================================================= */}
              {/* BANNER */}
              {/* ================================================= */}

              <div className="md:col-span-2">
                <Label>
                  Business banner
                  <Required />
                </Label>

                <div className="mt-2 space-y-3 rounded-xl border bg-muted p-4">
                  <div className="h-48 w-full overflow-hidden rounded-xl border bg-card">
                    {t.banner ? (
                      <img
                        src={t.banner}
                        alt="Business banner"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                        No banner
                      </div>
                    )}
                  </div>

                  <Input
                    type="file"
                    accept="image/*"
                    disabled={isBusy || uploading === "banner"}
                    onChange={(e) => uploadImage(e, "banner")}
                  />

                  <Input
                    value={t.banner || ""}
                    maxLength={250}
                    disabled={isBusy}
                    onChange={(e) => setBusinessField("banner", e.target.value)}
                    placeholder="Paste business banner URL"
                  />

                  {uploading === "banner" && (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Uploading banner...
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================= */}
        {/* STORE SETTINGS */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "store" && (
          <div>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Store settings</h2>

                <p className="mt-1 text-sm text-muted-foreground">
                  Configure your store timings, colors and ordering rules.
                </p>
              </div>

              {canSaveBusiness && renderBusinessActions()}
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* STOREFRONT SLUG */}
              <div className="md:col-span-2">
                <Label
                  htmlFor="settings-storefront-slug"
                  className="mb-1.5 block"
                >
                  Your business link <Required />
                </Label>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-xs text-muted-foreground">
                      Update with a unique name, e.g. your-business.indocia.in
                    </span>

                    {!t.slug && slugify(t.name).length >= 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setBusinessField("slug", slugify(t.name));
                          setSlugAvailable(null);
                          setSlugError("");
                        }}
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
                          https://{t.slug}.indocia.in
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
                        id="settings-storefront-slug"
                        className="w-full"
                        placeholder="your-business"
                        value={t.slug || ""}
                        maxLength={40}
                        disabled={isBusy}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        inputMode="url"
                        aria-invalid={slugAvailable === false}
                        aria-describedby={
                          slugAvailable === false && slugError
                            ? "settings-storefront-slug-preview settings-storefront-slug-help"
                            : "settings-storefront-slug-preview"
                        }
                        onChange={(e) => {
                          const value = slugify(e.target.value);
                          slugCheckSeqRef.current += 1;
                          setSlugChecking(false);
                          setBusinessField("slug", value);
                          setSlugAvailable(null);
                          setSlugError("");
                        }}
                      />

                      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
                        <p
                          id="settings-storefront-slug-preview"
                          className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
                        >
                          Preview:{" "}
                          <span className="font-medium text-foreground">
                            https://{t.slug || "your-business"}.indocia.in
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
                          disabled={
                            isBusy || slugChecking || slugAvailable !== true
                          }
                          onClick={() => setSlugLocked(true)}
                        >
                          Done
                        </Button>
                      </div>

                      {slugAvailable === false && slugError && (
                        <p
                          id="settings-storefront-slug-help"
                          className="text-xs text-red-600"
                          role="alert"
                        >
                          {slugError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
              {/* PRIMARY COLOR */}
              <div>
                <Label>
                  Primary color
                  <Required />
                </Label>

                <div className="mt-1.5 flex gap-3">
                  <Input
                    type="color"
                    value={t.primaryColor || "#000000"}
                    disabled={isBusy}
                    onChange={(e) =>
                      setBusinessField("primaryColor", e.target.value)
                    }
                    className="h-10 w-14 cursor-pointer p-1"
                  />

                  <Input
                    value={t.primaryColor || "#000000"}
                    maxLength={20}
                    disabled={isBusy}
                    onChange={(e) =>
                      setBusinessField("primaryColor", e.target.value)
                    }
                    className="flex-1"
                  />
                </div>
              </div>
              {/* ACCENT COLOR */}
              <div>
                <Label>
                  Accent color
                  <Required />
                </Label>

                <div className="mt-1.5 flex gap-3">
                  <Input
                    type="color"
                    value={t.accentColor || "#000000"}
                    disabled={isBusy}
                    onChange={(e) =>
                      setBusinessField("accentColor", e.target.value)
                    }
                    className="h-10 w-14 cursor-pointer p-1"
                  />

                  <Input
                    value={t.accentColor || "#000000"}
                    maxLength={20}
                    disabled={isBusy}
                    onChange={(e) =>
                      setBusinessField("accentColor", e.target.value)
                    }
                    className="flex-1"
                  />
                </div>
              </div>
              {posModeOptions.length > 0 && (
                <div className="md:col-span-2 mt-2 border-t border-border pt-4">
                  <button
                    type="button"
                    aria-expanded={orderTypesOpen}
                    aria-controls="order-types-settings"
                    className="flex w-full items-center justify-between gap-3 text-left"
                    onClick={() => setOrderTypesOpen((open) => !open)}
                  >
                    <span>
                      <span className="block text-sm font-semibold">
                        Order types
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        Choose which order types appear in the Point of Sale and
                        the customer cart. At least one stays enabled.
                      </span>
                    </span>

                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                        orderTypesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {orderTypesOpen && (
                    <div id="order-types-settings" className="mt-3 pt-3">
                      {/* Avg time for preparation and service */}
                      {showPrepTime && (
                        <div>
                          <Label>Avg time (mins)</Label>

                          <Input
                            type="number"
                            min={0}
                            max={999}
                            value={t.prepTimeMins ?? 0}
                            disabled={isBusy}
                            onChange={(e) => {
                              const value = Number(e.target.value);

                              if (value < 0 || value > 999) {
                                return;
                              }

                              setBusinessField("prepTimeMins", value);
                            }}
                            className="mt-1.5"
                          />
                        </div>
                      )}

                      <div className="mt-3 rounded-lg border">
                        {posModeOptions.map((option) => {
                          const checked = selectedPosModes.includes(option.id);
                          const isLastEnabled =
                            checked && selectedPosModes.length === 1;

                          return (
                            <label
                              key={option.id}
                              className="flex cursor-pointer items-center justify-between gap-3 border-b p-3 last:border-b-0 hover:bg-muted"
                            >
                              <div>
                                <div className="text-sm font-medium">
                                  {option.label}
                                </div>

                                <div className="text-xs text-muted-foreground">
                                  {option.description}
                                </div>
                              </div>

                              <Switch
                                checked={checked}
                                disabled={isBusy || isLastEnabled}
                                onCheckedChange={(value) =>
                                  togglePosMode(option.id, value)
                                }
                              />
                            </label>
                          );
                        })}

                        {selectedPosModes.includes("delivery") && (
                          <div className="grid grid-cols-1 gap-4 border-t p-4 md:grid-cols-2">
                            <div>
                              <Label>Delivery fee (₹)</Label>

                              <Input
                                type="number"
                                min={0}
                                max={99999}
                                value={t.deliveryFee ?? 0}
                                disabled={isBusy}
                                onChange={(e) => {
                                  const value = Number(e.target.value);

                                  if (value < 0 || value > 99999) {
                                    return;
                                  }

                                  setBusinessField("deliveryFee", value);
                                }}
                                className="mt-1.5"
                              />
                            </div>

                            <div>
                              <Label>Minimum order (₹)</Label>

                              <Input
                                type="number"
                                min={0}
                                max={99999}
                                value={t.minOrder ?? 0}
                                disabled={isBusy}
                                onChange={(e) => {
                                  const value = Number(e.target.value);

                                  if (value < 0 || value > 99999) {
                                    return;
                                  }

                                  setBusinessField("minOrder", value);
                                }}
                                className="mt-1.5"
                              />
                            </div>

                            <div className="md:col-span-2">
                              <Label>
                                How customers verify their delivery address
                              </Label>

                              <Select
                                value={deliverySettings.verificationMode}
                                disabled={isBusy}
                                onValueChange={(value) =>
                                  setDeliverySettings({
                                    verificationMode: value,
                                  })
                                }
                              >
                                <SelectTrigger className="mt-1.5">
                                  <SelectValue />
                                </SelectTrigger>

                                <SelectContent>
                                  <SelectItem value="auto">
                                    Automatic
                                  </SelectItem>
                                  <SelectItem value="geo">
                                    Require current location
                                  </SelectItem>
                                  <SelectItem value="pincode">
                                    Require PIN code
                                  </SelectItem>
                                </SelectContent>
                              </Select>

                              <p className="mt-1 text-xs text-muted-foreground">
                                {deliverySettings.verificationMode === "auto"
                                  ? `Your business type currently uses ${
                                      resolvedVerificationMode === "geo"
                                        ? "the customer's current location"
                                        : "a PIN code"
                                    }. Food businesses ask for location; retail shops ask for a PIN code.`
                                  : resolvedVerificationMode === "geo"
                                    ? "Customers must share their current location before placing a delivery order. Used for radius checks and distance fees."
                                    : "Customers must enter a 6-digit PIN code before placing a delivery order. Use the serviceable PIN list below to control the area."}
                              </p>

                              {resolvedVerificationMode === "geo" &&
                                !storeCoordinates && (
                                  <p className="mt-1 text-xs font-medium text-amber-700">
                                    Set your store location below so radius
                                    checks and distance fees can work.
                                  </p>
                                )}
                            </div>

                            {(resolvedVerificationMode === "geo" ||
                              storeCoordinates) && (
                              <div className="md:col-span-2 rounded-lg border p-3">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                  <div className="min-w-0">
                                    <div className="text-sm font-medium">
                                      Store location
                                    </div>

                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                      Used to measure the delivery radius.{" "}
                                      {storeCoordinates
                                        ? "Location saved."
                                        : "Not captured yet - use the button to set it."}
                                    </p>

                                    {storeLocationAddress && (
                                      <p className="mt-1 break-words text-xs font-medium text-foreground">
                                        {storeLocationAddress}
                                      </p>
                                    )}

                                    {storeCoordinates && (
                                      <a
                                        href={`https://www.google.com/maps?q=${storeCoordinates.latitude},${storeCoordinates.longitude}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="mt-1 inline-block text-xs font-medium text-primary underline"
                                      >
                                        {storeCoordinates.latitude.toFixed(5)},{" "}
                                        {storeCoordinates.longitude.toFixed(5)}
                                      </a>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      disabled={isBusy || locatingStore}
                                      onClick={captureStoreLocation}
                                      className="shrink-0"
                                    >
                                      {locatingStore ? (
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                      ) : null}
                                      Use current location
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      onClick={() =>
                                        setStoreLocationPickerOpen(true)
                                      }
                                      className="shrink-0"
                                    >
                                      Select from map
                                    </Button>
                                    {storeLocationPickerOpen ? (
                                      <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() =>
                                          setStoreLocationPickerOpen(false)
                                        }
                                        className="shrink-0"
                                      >
                                        Cancel
                                      </Button>
                                    ) : null}
                                  </div>
                                </div>

                                {storeLocationPickerOpen && (
                                  <DeliveryLocationPicker
                                    initialLocation={storeCoordinates}
                                    fallbackCenter={storeCoordinates}
                                    onClose={() =>
                                      setStoreLocationPickerOpen(false)
                                    }
                                    onSelect={(location) => {
                                      const point = {
                                        latitude: Number(location.latitude),
                                        longitude: Number(location.longitude),
                                      };
                                      setStoreCoordinates(
                                        point,
                                        location.address || "",
                                      );
                                      setStoreSelectedLocation(location);
                                      setStoreLocationPickerOpen(false);
                                    }}
                                  />
                                )}
                              </div>
                            )}

                            {resolvedVerificationMode === "geo" && (
                              <>
                                <div>
                                  <Label>Maximum delivery radius (km)</Label>

                                  <Input
                                    type="number"
                                    min={0}
                                    max={500}
                                    step="0.5"
                                    value={deliverySettings.radiusKm}
                                    disabled={isBusy}
                                    onChange={(e) =>
                                      setDeliverySettings({
                                        radiusKm: Number(e.target.value),
                                      })
                                    }
                                    className="mt-1.5"
                                  />

                                  <p className="mt-1 text-xs text-muted-foreground">
                                    0 = no maximum. Customers beyond this radius
                                    follow the out-of-range rule below.
                                  </p>
                                </div>

                                <div>
                                  <Label>Free delivery within (km)</Label>

                                  <Input
                                    type="number"
                                    min={0}
                                    max={500}
                                    step="0.5"
                                    value={deliverySettings.freeRadiusKm}
                                    disabled={isBusy}
                                    onChange={(e) =>
                                      setDeliverySettings({
                                        freeRadiusKm: Number(e.target.value),
                                      })
                                    }
                                    className="mt-1.5"
                                  />

                                  <p className="mt-1 text-xs text-muted-foreground">
                                    Orders inside this distance pay no delivery
                                    fee.
                                  </p>
                                </div>

                                <div>
                                  <Label>
                                    Charge per km beyond free radius (₹)
                                  </Label>

                                  <Input
                                    type="number"
                                    min={0}
                                    max={100000}
                                    value={deliverySettings.perKmFee}
                                    disabled={isBusy}
                                    onChange={(e) =>
                                      setDeliverySettings({
                                        perKmFee: Number(e.target.value),
                                      })
                                    }
                                    className="mt-1.5"
                                  />

                                  <p className="mt-1 text-xs text-muted-foreground">
                                    0 = use the flat delivery fee above for
                                    every distance.
                                  </p>
                                </div>
                              </>
                            )}

                            <div>
                              <Label>
                                {resolvedVerificationMode === "geo"
                                  ? "When the address is out of range"
                                  : "When the PIN code is not serviceable"}
                              </Label>

                              <Select
                                value={deliverySettings.outOfRangeAction}
                                disabled={isBusy}
                                onValueChange={(value) =>
                                  setDeliverySettings({
                                    outOfRangeAction: value,
                                  })
                                }
                              >
                                <SelectTrigger className="mt-1.5">
                                  <SelectValue />
                                </SelectTrigger>

                                <SelectContent>
                                  <SelectItem value="block">
                                    Block delivery
                                  </SelectItem>
                                  <SelectItem value="warn">
                                    Allow with a warning
                                  </SelectItem>
                                  <SelectItem value="pickup">
                                    Switch the customer to pickup
                                  </SelectItem>
                                </SelectContent>
                              </Select>

                              <p className="mt-1 text-xs text-muted-foreground">
                                Applies when the customer is beyond the radius
                                or their PIN code is not serviceable.
                              </p>
                            </div>

                            <div className="md:col-span-2">
                              <Label>
                                Serviceable PIN codes
                                {resolvedVerificationMode === "pincode"
                                  ? ""
                                  : " (optional)"}
                              </Label>

                              <Input
                                value={deliveryPincodeDraft}
                                disabled={isBusy}
                                onChange={(e) => {
                                  const value = e.target.value;

                                  setDeliveryPincodeDraft(value);
                                  setDeliverySettings({
                                    servicePincodes: value,
                                  });
                                }}
                                placeholder="560001, 560002, 560003"
                                className="mt-1.5"
                              />

                              <p className="mt-1 text-xs text-muted-foreground">
                                Comma separated.{" "}
                                {resolvedVerificationMode === "pincode"
                                  ? "Customers outside this list follow the rule above. Leave empty to accept every valid PIN code."
                                  : "Optional extra check when a PIN code is known; the radius above is the primary limit."}
                              </p>
                            </div>

                            <div className="md:col-span-2">
                              <Label>
                                Delivery note shown in the cart (optional)
                              </Label>

                              <Textarea
                                value={deliverySettings.note}
                                disabled={isBusy}
                                onChange={(e) =>
                                  setDeliverySettings({ note: e.target.value })
                                }
                                placeholder="e.g. Delivery in 30-45 mins"
                                className="mt-1.5 w-full"
                                rows={3}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* PROPERTY STAY TIMES */}
              {isStay && (
                <div className="md:col-span-2 mt-2 rounded-xl border bg-muted p-4">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Check-in &amp; check-out
                    </h3>

                    <p className="mt-0.5 text-xs text-muted-foreground">
                      One time for the whole property, shown on every day of the
                      week and on the storefront stay pages.
                    </p>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="min-w-0">
                      <Label className="text-xs">Check-in time</Label>
                      <SettingsTimeInput
                        step="60"
                        disabled={isBusy}
                        value={stayTimes.checkIn}
                        onChange={(event) =>
                          updateStayTime("checkIn", event.target.value)
                        }
                        className="mt-1"
                        inputClassName="bg-card"
                      />
                    </div>

                    <div className="min-w-0">
                      <Label className="text-xs">Check-out time</Label>
                      <SettingsTimeInput
                        step="60"
                        disabled={isBusy}
                        value={stayTimes.checkOut}
                        onChange={(event) =>
                          updateStayTime("checkOut", event.target.value)
                        }
                        className="mt-1"
                        inputClassName="bg-card"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* WEEKDAY HOURS */}
              <div className="md:col-span-2 mt-2 border-t border-border pt-4">
                <button
                  type="button"
                  aria-expanded={weeklyHoursOpen}
                  aria-controls="weekly-hours-settings"
                  className="flex w-full items-center justify-between gap-3 text-left"
                  onClick={() => setWeeklyHoursOpen((open) => !open)}
                >
                  <span>
                    <span className="block text-sm font-semibold">
                      Weekly hours
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Pick a day to edit its shifts and breaks, or set it open
                      24 hours.
                    </span>
                  </span>

                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                      weeklyHoursOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {weeklyHoursOpen && (
                  <div id="weekly-hours-settings" className="mt-3 pt-3">
                    {/* DAY TABS */}
                    <div className="mt-3 grid grid-cols-7 gap-1 rounded-xl bg-muted p-1">
                      {WEEK_DAYS.map(({ key, short }) => {
                        const day = normalizedHours[key] || {};

                        const isActive = activeDay === key;

                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={isBusy}
                            onClick={() => setActiveDay(key)}
                            title={
                              day.closed
                                ? "Closed"
                                : `${day.open || "?"} - ${day.close || "?"}`
                            }
                            className={`flex flex-col items-center rounded-lg px-1 py-2 text-xs font-medium transition-all ${isActive ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            <span>{short}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* SELECTED DAY EDITOR */}
                    {(() => {
                      const day = normalizedHours[activeDay] || {};

                      const updateDay = (patch) =>
                        updateDayHours(activeDay, patch);
                      const is24Hours = isAllDayHours(day);

                      return (
                        <div className="mt-3 space-y-3 rounded-xl border bg-muted p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <Label className="text-sm font-semibold">
                              {
                                WEEK_DAYS.find((d) => d.key === activeDay)
                                  ?.label
                              }
                            </Label>

                            <div className="flex flex-wrap items-center gap-4">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={applyHoursToAllDays}
                              >
                                Apply to all days
                              </Button>

                              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Switch
                                  checked={is24Hours}
                                  disabled={isBusy}
                                  onCheckedChange={(value) =>
                                    setDayAllDay(activeDay, value)
                                  }
                                />
                                24 hours
                              </label>

                              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                <input
                                  type="checkbox"
                                  checked={!day.closed}
                                  disabled={isBusy}
                                  onChange={(event) =>
                                    updateDay({ closed: !event.target.checked })
                                  }
                                />
                                Open
                              </label>
                            </div>
                          </div>

                          {is24Hours ? (
                            <p className="text-xs text-muted-foreground">
                              Open from 12:00 AM to 11:59 PM. Turn off 24 hours
                              to edit the shift, break or second shift.
                            </p>
                          ) : day.closed ? (
                            <p className="text-xs text-muted-foreground">
                              This day is marked closed.
                            </p>
                          ) : (
                            <>
                              {/* SHIFT 1 */}
                              <div className="grid grid-cols-2 gap-2">
                                <div className="min-w-0">
                                  <Label className="text-xs">Opens at</Label>

                                  <SettingsTimeInput
                                    step="60"
                                    value={day.open || ""}
                                    disabled={isBusy}
                                    onChange={(e) =>
                                      updateDay({ open: e.target.value })
                                    }
                                    className="mt-1"
                                  />
                                </div>

                                <div className="min-w-0">
                                  <Label className="text-xs">Closes at</Label>

                                  <SettingsTimeInput
                                    step="60"
                                    value={day.close || ""}
                                    disabled={isBusy}
                                    onChange={(e) =>
                                      updateDay({ close: e.target.value })
                                    }
                                    className="mt-1"
                                  />
                                </div>
                              </div>

                              {/* BREAK */}
                              <div className="rounded-lg border bg-card p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <Label className="text-xs font-medium">
                                    Break hours
                                  </Label>

                                  {day.break?.start && day.break?.end && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => updateDay({ break: null })}
                                      className="text-xs font-medium text-danger hover:underline"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>

                                <div className="mt-2 grid grid-cols-2 gap-2">
                                  <SettingsTimeInput
                                    step="60"
                                    value={day.break?.start || ""}
                                    disabled={isBusy}
                                    onChange={(e) =>
                                      updateDay({
                                        break: {
                                          ...(day.break || {}),
                                          start: e.target.value,
                                        },
                                      })
                                    }
                                  />

                                  <SettingsTimeInput
                                    step="60"
                                    value={day.break?.end || ""}
                                    disabled={isBusy}
                                    onChange={(e) =>
                                      updateDay({
                                        break: {
                                          ...(day.break || {}),
                                          end: e.target.value,
                                        },
                                      })
                                    }
                                  />
                                </div>

                                <p className="mt-1.5 text-[11px] text-muted-foreground">
                                  Breaks can be during either shift or in the
                                  gap between them, within the
                                  opening-to-final-close range. Example: 9:00
                                  AM-1:00 PM, break 2:30-4:00 PM, second shift
                                  5:30-8:30 PM. A break in the gap does not
                                  change booking availability.
                                </p>
                              </div>

                              {/* SECOND SHIFT */}
                              <div className="rounded-lg border bg-card p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <Label className="text-xs font-medium">
                                    Second shift
                                  </Label>

                                  {day.shift2 ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        updateDay({ shift2: null })
                                      }
                                      className="text-xs font-medium text-danger hover:underline"
                                    >
                                      Remove
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        updateDay({
                                          shift2: { open: "", close: "" },
                                        })
                                      }
                                      className="text-xs font-medium text-primary hover:underline"
                                    >
                                      + Add shift
                                    </button>
                                  )}
                                </div>

                                {day.shift2 && (
                                  <div className="mt-2 grid grid-cols-2 gap-2">
                                    <SettingsTimeInput
                                      step="60"
                                      value={day.shift2.open || ""}
                                      disabled={isBusy}
                                      onChange={(e) =>
                                        updateDay({
                                          shift2: {
                                            ...(day.shift2 || {}),
                                            open: e.target.value,
                                          },
                                        })
                                      }
                                    />

                                    <SettingsTimeInput
                                      step="60"
                                      value={day.shift2.close || ""}
                                      disabled={isBusy}
                                      onChange={(e) =>
                                        updateDay({
                                          shift2: {
                                            ...(day.shift2 || {}),
                                            close: e.target.value,
                                          },
                                        })
                                      }
                                    />
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* PRODUCT CONFIGURATION */}
              <div className="md:col-span-2 border-t pt-4">
                <button
                  type="button"
                  aria-expanded={productConfigurationOpen}
                  aria-controls="product-configuration-settings"
                  className="flex w-full items-center justify-between gap-3 text-left"
                  onClick={() => setProductConfigurationOpen((open) => !open)}
                >
                  <span>
                    <span className="block text-sm font-semibold">
                      Product label &amp; variants
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Manage product labels and variant price display across
                      your storefront.
                    </span>
                  </span>

                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                      productConfigurationOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {productConfigurationOpen && (
                  <div
                    id="product-configuration-settings"
                    className="mt-3 pt-3"
                  >
                    <div className="grid gap-4">
                      <div>
                        <div className="mt-3 rounded-lg border">
                          <label className="flex cursor-pointer items-center justify-between gap-3 p-3 border-b hover:bg-muted">
                            <div>
                              <div className="text-sm font-medium">
                                Show price on each variant
                              </div>

                              <div className="text-xs text-muted-foreground">
                                Display the extra cost, for example “Large
                                (+₹200)”, on product and shop pages.
                              </div>
                            </div>

                            <Switch
                              checked={storefrontShowsVariantPriceDelta(
                                t || {},
                              )}
                              disabled={isBusy}
                              onCheckedChange={(v) =>
                                setStorefrontSetting({
                                  hideVariantPriceDelta: !v,
                                })
                              }
                            />
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-3 border-b p-3 hover:bg-muted">
                            <div>
                              <div className="text-sm font-medium">
                                Show product label
                              </div>

                              <div className="text-xs text-muted-foreground">
                                Appears on the add / edit product screen, in the
                                storefront filter and on every product.
                              </div>
                            </div>

                            <Switch
                              checked={productLabel.enabled}
                              disabled={isBusy}
                              onCheckedChange={(v) =>
                                setProductLabel({ enabled: v })
                              }
                            />
                          </label>

                          {productLabel.enabled && (
                            <div className="grid gap-3 p-3 sm:grid-cols-2">
                              <div>
                                <Label>First option</Label>

                                <Input
                                  maxLength={24}
                                  disabled={isBusy}
                                  value={productLabel.labels[0]}
                                  onChange={(e) =>
                                    setProductLabel({
                                      labels: [
                                        e.target.value,
                                        productLabel.labels[1],
                                      ],
                                    })
                                  }
                                  className="mt-1.5"
                                />
                              </div>

                              <div>
                                <Label>Second option</Label>

                                <Input
                                  maxLength={24}
                                  disabled={isBusy}
                                  value={productLabel.labels[1]}
                                  onChange={(e) =>
                                    setProductLabel({
                                      labels: [
                                        productLabel.labels[0],
                                        e.target.value,
                                      ],
                                    })
                                  }
                                  className="mt-1.5"
                                />
                              </div>

                              <p className="text-xs text-muted-foreground sm:col-span-2">
                                Customers always get an "All" option besides
                                these two in the storefront filter.
                                {productLabel.kind === "gender" &&
                                  " Services that suit everyone can stay on Unisex."}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RETURNS */}

              <div className="border-t pt-4 md:col-span-2">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Label className="text-sm font-semibold">
                      Accept returns
                    </Label>

                    <p className="mt-1 text-xs text-muted-foreground">
                      Let customers ask to send a delivered order back from
                      their order history. You review every request before it is
                      approved.
                    </p>
                  </div>

                  <Switch
                    checked={returnSettings.enabled}
                    disabled={isBusy}
                    onCheckedChange={(value) =>
                      setReturnSettings({ enabled: value })
                    }
                  />
                </div>

                {returnSettings.enabled && (
                  <div className="mt-4 space-y-4">
                    <div className="max-w-xs">
                      <Label>Return window (days)</Label>

                      <Input
                        type="number"
                        min={1}
                        max={60}
                        className="mt-1.5"
                        disabled={isBusy}
                        value={returnSettings.windowDays}
                        onChange={(e) => {
                          const value = Number(e.target.value);

                          if (value < 1 || value > 60) {
                            return;
                          }

                          setReturnSettings({ windowDays: value });
                        }}
                      />

                      <p className="mt-1 text-xs text-muted-foreground">
                        How many days after an order a customer may request a
                        return.
                      </p>
                    </div>

                    <div>
                      <Label>Return policy (optional)</Label>

                      <textarea
                        rows={3}
                        maxLength={800}
                        disabled={isBusy}
                        value={returnSettings.policy}
                        onChange={(e) =>
                          setReturnSettings({ policy: e.target.value })
                        }
                        placeholder="e.g. Items must be unused and in their original packaging."
                        className="mt-1.5 w-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {/* ================================================= */}
        {/* PAYMENTS */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "payments" && (
          <div>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Payments</h2>

                <p className="mt-1 text-sm text-muted-foreground">
                  Choose how customers pay and what happens after checkout.
                </p>
              </div>

              {canSaveBusiness && renderBusinessActions()}
            </div>

            {/* PAYMENT METHODS */}

            <section>
              <h3 className="text-sm font-semibold">Payment methods</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Set the options customers can use at checkout.
              </p>

              <div className="mt-3 space-y-3">
                <Card className="p-3.5 shadow-none">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="text-sm font-semibold">
                        Cash on delivery
                      </Label>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Accept cash on delivery or pickup.
                      </p>
                    </div>

                    <Switch
                      checked={paymentSettings.cod.enabled}
                      disabled={isBusy}
                      onCheckedChange={(value) => setCod({ enabled: value })}
                    />
                  </div>

                  {paymentSettings.cod.enabled && (
                    <div className="mt-3 border-t pt-3">
                      <Label className="text-xs">
                        COD message to customers (optional)
                      </Label>

                      <Input
                        className="mt-1.5 h-9"
                        maxLength={240}
                        disabled={isBusy}
                        value={paymentSettings.cod.note}
                        onChange={(e) => setCod({ note: e.target.value })}
                        placeholder="e.g. Please keep exact change ready"
                      />

                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Shown next to the cash option at checkout.
                      </p>
                    </div>
                  )}
                </Card>

                <Card className="p-3.5 shadow-none">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="text-sm font-semibold">
                        UPI payments
                      </Label>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Customers pay directly to your UPI ID.
                      </p>
                    </div>

                    <Switch
                      checked={paymentSettings.upi.enabled}
                      disabled={isBusy}
                      onCheckedChange={(value) => {
                        setUpi({ enabled: value });

                        if (!value) {
                          setOnline({ enabled: false });
                        }
                      }}
                    />
                  </div>

                  {paymentSettings.upi.enabled && (
                    <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <Label className="text-xs">
                          UPI ID <Required />
                        </Label>

                        <Input
                          className={`mt-1.5 h-9 ${
                            upiIdMissing || upiIdInvalid
                              ? "border-red-500 focus-visible:ring-red-500"
                              : ""
                          }`}
                          maxLength={120}
                          disabled={isBusy}
                          aria-invalid={upiIdMissing || upiIdInvalid}
                          value={paymentSettings.upi.id}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setUpi({ id: nextId });

                            if (!nextId.trim()) {
                              setOnline({ enabled: false });
                            }
                          }}
                          placeholder="yourname@bank"
                        />

                        {upiIdMissing ? (
                          <p className="mt-1 text-[11px] text-red-600">
                            UPI ID is required.
                          </p>
                        ) : upiIdInvalid ? (
                          <p className="mt-1 text-[11px] text-red-600">
                            Use the name@bank format.
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            e.g. 9876543210@okhdfcbank
                          </p>
                        )}
                      </div>

                      <div className="min-w-0">
                        <Label className="text-xs">Payee name (optional)</Label>

                        <Input
                          className="mt-1.5 h-9"
                          maxLength={80}
                          disabled={isBusy}
                          value={paymentSettings.upi.name}
                          onChange={(e) => setUpi({ name: e.target.value })}
                          placeholder={t?.name || "Your business name"}
                        />

                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Shown in the customer&apos;s UPI app.
                        </p>
                      </div>

                      {/* BUSINESS UPI QR */}

                      <div className="min-w-0 sm:col-span-2">
                        <Label className="text-xs">
                          Business UPI QR code (optional)
                        </Label>

                        <div className="mt-1.5 flex flex-col gap-3 rounded-xl border bg-muted p-3 sm:flex-row">
                          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-card">
                            {paymentSettings.upi.qr ? (
                              <img
                                src={paymentSettings.upi.qr}
                                alt="Business UPI QR code"
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                No QR
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-2">
                            <Input
                              type="file"
                              accept="image/*"
                              disabled={isBusy || uploading === "upiQr"}
                              onChange={(e) => uploadImage(e, "upiQr")}
                            />

                            <Input
                              value={paymentSettings.upi.qr || ""}
                              maxLength={500}
                              disabled={isBusy}
                              onChange={(e) => setUpi({ qr: e.target.value })}
                              placeholder="Paste QR code image URL"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {uploading === "upiQr" ? (
                                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Uploading QR code...
                                </p>
                              ) : (
                                <p className="text-[11px] text-muted-foreground">
                                  PNG or JPG of your UPI QR (up to 5 MB).
                                </p>
                              )}

                              {paymentSettings.upi.qr ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => setUpi({ qr: "" })}
                                >
                                  Remove
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          Optional. Shown as a &quot;Pay by Scan&quot; option on
                          the order checkout page for orders above ₹
                          {QR_SCAN_MINIMUM.toLocaleString("en-IN")}.
                        </p>
                      </div>
                    </div>
                  )}
                </Card>
              </div>
            </section>

            {/* CHECKOUT BEHAVIOUR */}

            <section className="mt-6">
              <h3 className="text-sm font-semibold">Checkout behaviour</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Control what opens when an order is placed.
              </p>

              {paymentSettings.upi.enabled && (
                <Card className="mt-3 p-3.5 shadow-none">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="text-sm font-semibold">
                        Collect payment at checkout
                      </Label>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Open payment options immediately after an order is
                        placed. Customers pay directly to your UPI ID.
                      </p>
                    </div>

                    <Switch
                      checked={paymentSettings.online.enabled}
                      disabled={isBusy || !upiReadyForPayment}
                      onCheckedChange={(value) => setOnline({ enabled: value })}
                    />
                  </div>

                  {!upiReadyForPayment && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Add a valid UPI ID to enable this.
                    </p>
                  )}
                </Card>
              )}

              <Card className="mt-3 p-3.5 shadow-none">
                <button
                  type="button"
                  aria-expanded={paymentsAdvancedOpen}
                  className="flex w-full items-center justify-between gap-2 text-left"
                  onClick={() => setPaymentsAdvancedOpen((open) => !open)}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      Advanced settings
                    </span>

                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Applies to storefront checkout and POS payments
                    </span>
                  </span>

                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                      paymentsAdvancedOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {paymentsAdvancedOpen && (
                  <div className="mt-3 border-t pt-3">
                    <Label className="text-xs">
                      Order status after payment
                    </Label>

                    <Select
                      value={statusOnPayment}
                      disabled={isBusy}
                      onValueChange={(value) =>
                        savePosSettings({ statusOnPayment: value })
                      }
                    >
                      <SelectTrigger className="mt-1.5 h-9">
                        <SelectValue placeholder="Choose status" />
                      </SelectTrigger>

                      <SelectContent>
                        {paymentStatusOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Used by storefront checkout and POS for all order types.
                    </p>
                  </div>
                )}
              </Card>
            </section>

            {/* WHATSAPP */}

            <section className="mt-6">
              <h3 className="text-sm font-semibold">WhatsApp</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Keep customers connected without extra steps.
              </p>

              <div className="mt-3 space-y-3">
                <Card className="p-3.5 shadow-none">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="text-sm font-semibold">
                        Enquiry on WhatsApp
                      </Label>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Let customers enquire about their cart without placing
                        an order.
                      </p>
                    </div>

                    <Switch
                      checked={whatsappSettings.enquiry.enabled}
                      disabled={isBusy}
                      onCheckedChange={(value) =>
                        setEnquirySettings({ enabled: value })
                      }
                    />
                  </div>

                  {whatsappSettings.enquiry.enabled && (
                    <div className="mt-3 border-t pt-3">
                      <Label className="text-xs">Enquiry message</Label>

                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Prefilled when the customer taps Enquiry. Placeholders:{" "}
                        {"{storeName}"}, {"{items}"}, {"{total}"}, {"{name}"},{" "}
                        {"{phone}"}, {"{notes}"}, {"{mode}"}.
                      </p>

                      <textarea
                        className="mt-2 min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        maxLength={2000}
                        disabled={isBusy}
                        value={whatsappSettings.enquiry.message}
                        onChange={(e) =>
                          setEnquirySettings({ message: e.target.value })
                        }
                        placeholder={DEFAULT_ENQUIRY_WHATSAPP_MESSAGE}
                      />

                      <div className="mt-2 flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words text-[11px] text-muted-foreground">
                          Preview:{" "}
                          {formatEnquiryWhatsAppMessage(
                            whatsappSettings.enquiry.message,
                            {
                              storeName: t?.name || "Your store",
                              items: "2 × Samosa\n1 × Masala Dosa",
                              total: "₹180",
                              name: "Customer",
                              phone: "+919876543210",
                              notes: "Less spice please",
                              mode: "Pickup",
                            },
                          )}
                        </p>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shrink-0"
                          disabled={isBusy}
                          onClick={() =>
                            setEnquirySettings({
                              message: DEFAULT_ENQUIRY_WHATSAPP_MESSAGE,
                            })
                          }
                        >
                          Reset
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>

                <Card className="p-3.5 shadow-none">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Label className="text-sm font-semibold">
                        Open WhatsApp after ordering
                      </Label>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Open WhatsApp with order details after checkout.
                      </p>
                    </div>

                    <Switch
                      checked={whatsappSettings.afterOrder.redirectToWhatsApp}
                      disabled={isBusy}
                      onCheckedChange={(value) =>
                        setAfterOrderSettings({ redirectToWhatsApp: value })
                      }
                    />
                  </div>
                </Card>
              </div>
            </section>

            {/* INVOICE MESSAGE */}

            <section className="mt-6">
              <Card className="p-3.5 shadow-none">
                <button
                  type="button"
                  aria-expanded={invoiceMessageOpen}
                  className="flex w-full items-center justify-between gap-2 text-left"
                  onClick={() => setInvoiceMessageOpen((open) => !open)}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      Invoice WhatsApp message
                    </span>

                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Used by POS “Send Invoice”.
                    </span>
                  </span>

                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                      invoiceMessageOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {invoiceMessageOpen && (
                  <div className="mt-3 border-t pt-3">
                    <Label className="text-xs">Message</Label>

                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Placeholders: {"{customerName}"}, {"{invoiceNumber}"},{" "}
                      {"{total}"}, {"{invoiceLink}"}.
                    </p>

                    <textarea
                      className="mt-2 min-h-[110px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      maxLength={2000}
                      disabled={isBusy}
                      value={paymentSettings.invoiceMessage}
                      onChange={(e) => setInvoiceMessage(e.target.value)}
                      placeholder={DEFAULT_INVOICE_WHATSAPP_MESSAGE}
                    />

                    <div className="mt-2 flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-[11px] text-muted-foreground">
                        Preview:{" "}
                        {formatInvoiceWhatsAppMessage(
                          paymentSettings.invoiceMessage,
                          {
                            customerName: "Customer",
                            invoiceNumber: "INV-001",
                            total: "₹0",
                            invoiceLink: "https://example.com/invoice",
                          },
                        )}
                      </p>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        disabled={isBusy}
                        onClick={() =>
                          setInvoiceMessage(DEFAULT_INVOICE_WHATSAPP_MESSAGE)
                        }
                      >
                        Reset
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </section>
          </div>
        )}

        {/* ================================================= */}
        {/* MY PROFILE */}
        {/* ================================================= */}

        {/* ================================================= */}
        {/* STATUSES */}
        {/* ================================================= */}

        {canManageBusiness && activeTab === "statuses" && (
          <div>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">
                  Order & booking statuses
                </h2>

                <p className="mt-1 text-sm text-muted-foreground">
                  The workflow your team follows on each record type, set up for
                  your business type. Rename a step, hide one you don't use,
                  reorder them, or add a status of your own. Added statuses
                  appear in the POS status picker, order steppers and payment
                  status choice too. "Completed" and "Cancelled" are always the
                  final steps.
                </p>
              </div>

              {canSaveBusiness && renderBusinessActions()}
            </div>

            {workflows.map(({ kind, title, note }) => (
              <div key={kind} className="mb-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label className="text-sm font-semibold">{title}</Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {note}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => addStep(kind)}
                    >
                      Add status
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => resetWorkflow(kind)}
                    >
                      Reset to default
                    </Button>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {(statusConfig[kind] || []).map((row, index) => (
                    <div
                      key={row.key}
                      className="flex flex-wrap items-center gap-2 rounded-xl border p-2"
                    >
                      {/* Up / down */}
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          aria-label="Move step up"
                          disabled={isBusy || index === 0}
                          onClick={() => moveStep(kind, index, -1)}
                          className="rounded px-1 text-xs text-muted-foreground disabled:opacity-30"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          aria-label="Move step down"
                          disabled={
                            isBusy ||
                            index === (statusConfig[kind] || []).length - 1
                          }
                          onClick={() => moveStep(kind, index, 1)}
                          className="rounded px-1 text-xs text-muted-foreground disabled:opacity-30"
                        >
                          ▼
                        </button>
                      </div>

                      <div className="flex w-full min-w-0 flex-1 flex-col gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
                        <Input
                          className="h-8 w-full min-w-0 text-sm sm:flex-1"
                          maxLength={40}
                          disabled={isBusy}
                          value={statusLabelValue(kind, row)}
                          onChange={(e) => {
                            const value = e.target.value;

                            updateStatusLabelDraft(kind, row.key, value);
                            renameStep(kind, row.key, value);
                          }}
                          onBlur={() => clearStatusLabelDraft(kind, row.key)}
                        />

                        <span className="text-[11px] text-muted-foreground">
                          #{row.key}
                        </span>
                      </div>

                      <Switch
                        checked={row.enabled !== false}
                        disabled={isBusy}
                        onCheckedChange={(value) =>
                          toggleStep(kind, index, value)
                        }
                      />

                      {row.custom ? (
                        <button
                          type="button"
                          aria-label="Remove status"
                          disabled={isBusy}
                          onClick={() => removeStep(kind, index)}
                          className="rounded px-1 text-xs font-medium text-red-500 hover:bg-red-50 disabled:opacity-30"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <p className="mt-2 text-xs text-muted-foreground">
              Hidden steps no longer appear on new records, but older records
              saved with them stay intact and readable.
            </p>
          </div>
        )}

        {activeTab === "profile" && (
          <div>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">My profile</h2>

                <p className="mt-1 text-sm text-muted-foreground">
                  Manage your personal details and login information.
                </p>
              </div>

              {renderProfileActions()}
            </div>

            {user ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* OWNER NAME */}

                <div>
                  <Label>
                    Owner name
                    <Required />
                  </Label>

                  <Input
                    value={user.name || user.ownerName || ""}
                    maxLength={100}
                    disabled={isBusy}
                    onChange={(e) => setUserField("name", e.target.value)}
                    placeholder="Your full name"
                    className="mt-1.5 capitalize"
                  />
                </div>

                {/* PERSONAL PHONE - verified changes only */}

                <div>
                  <Label>
                    Personal phone
                    <Required />
                  </Label>

                  <PhoneInput
                    disabled
                    value={user.phone || ""}
                    onChange={() => {}}
                  />

                  <p className="mt-1 text-xs text-muted-foreground">
                    Your verified mobile number. Use OTP to change it.
                  </p>

                  <div className="mt-2 flex justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={openPhoneChange}
                    >
                      Change via OTP
                    </Button>
                  </div>

                  {phoneChangeOpen && (
                    <div className="mt-3 space-y-3 rounded-xl border bg-muted/30 p-3">
                      <div>
                        <Label htmlFor="profile-new-phone">
                          New mobile number
                        </Label>

                        <PhoneInput
                          id="profile-new-phone"
                          disabled={
                            phoneOtpSent || sendingPhoneOtp || verifyingPhoneOtp
                          }
                          value={phoneDraft}
                          onChange={setPhoneDraft}
                          className="mt-1.5"
                        />
                      </div>

                      {!phoneOtpSent ? (
                        <Button
                          type="button"
                          variant="primary"
                          className="w-full"
                          disabled={
                            !normalizePhone(phoneDraft) || sendingPhoneOtp
                          }
                          onClick={sendPhoneOtp}
                        >
                          {sendingPhoneOtp ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Sending...
                            </>
                          ) : (
                            "Send OTP"
                          )}
                        </Button>
                      ) : (
                        <>
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                            <div className="min-w-0 flex-1">
                              <Label htmlFor="profile-phone-otp">
                                6-digit OTP
                              </Label>

                              <Input
                                id="profile-phone-otp"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                value={phoneOtp}
                                onChange={(e) =>
                                  setPhoneOtp(
                                    e.target.value
                                      .replace(/\D/g, "")
                                      .slice(0, 6),
                                  )
                                }
                                placeholder="Enter OTP"
                                className="mt-1.5 tracking-[0.3em]"
                              />
                            </div>

                            <Button
                              type="button"
                              variant="primary"
                              disabled={
                                phoneOtp.length !== 6 || verifyingPhoneOtp
                              }
                              onClick={verifyPhoneOtp}
                            >
                              {verifyingPhoneOtp ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  Verifying...
                                </>
                              ) : (
                                "Verify & update"
                              )}
                            </Button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs text-muted-foreground">
                              OTP sent to {phoneDraft}
                            </p>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={phoneOtpSeconds > 0 || sendingPhoneOtp}
                              onClick={sendPhoneOtp}
                            >
                              {phoneOtpSeconds > 0
                                ? `Resend in ${Math.floor(phoneOtpSeconds / 60)}:${String(phoneOtpSeconds % 60).padStart(2, "0")}`
                                : "Resend OTP"}
                            </Button>
                          </div>
                        </>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={verifyingPhoneOtp}
                        onClick={closePhoneChange}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border bg-muted p-5 text-sm text-muted-foreground">
                Unable to load your profile.
              </div>
            )}
          </div>
        )}
      </div>

      {canSaveBusiness && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] shadow-[0_-8px_24px_rgba(15,23,42,0.10)] backdrop-blur sm:hidden">
          {renderBusinessActions(true)}
        </div>
      )}

      {activeTab === "profile" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] shadow-[0_-8px_24px_rgba(15,23,42,0.10)] backdrop-blur sm:hidden">
          {renderProfileActions(true)}
        </div>
      )}
    </div>
  );
}
