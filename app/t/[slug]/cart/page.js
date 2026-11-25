"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Trash2,
  Minus,
  Plus,
  ArrowLeft,
  MessageCircle,
  ShoppingBag,
  CircleCheckBig,
  MapPin,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Check,
  ChevronDown,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import {
  getDefaultAddress,
  newAddressId,
  normalizeAddresses,
  shortAddress,
} from "@/lib/addresses";
import {
  getStoredCustomer,
  storeCustomerSession,
  writeStoredOrderSuccess,
} from "@/lib/customer-session";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { getDayShifts, getDayKey, WEEK_DAYS } from "@/lib/business-hours";
import {
  buildWhatsAppUrl,
  normalizePhone,
  openExternalUrl,
} from "@/lib/phone";

const DAY_LABELS = Object.fromEntries(
  WEEK_DAYS.map(({ key, label }) => [key, label]),
);
import {
  getCurrentLocation,
  getReadableTextColor,
  getReadableColor,
} from "@/lib/utils";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { normalizeProductValue } from "@/lib/product-types";
import { productLabelValueText } from "@/components/slug/common/product-label";
import { supportsScheduling } from "@/lib/business-capabilities";
import { isServiceTemplate } from "@/lib/product-types";
import { resolvePaymentSettings } from "@/lib/payment-settings";
import {
  formatEnquiryWhatsAppMessage,
  resolveWhatsappSettings,
} from "@/lib/whatsapp-settings";
import { getStorefrontOrderModes } from "@/lib/pos/industry-config";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const detectServiceType = (item) => {
  if (item?.serviceType) {
    return String(item.serviceType).toLowerCase();
  }

  const text = `${item?.name || ""} ${item?.description || ""}`.toLowerCase();

  if (/\bmen\b|\bmen's\b|\bmens\b|\bgents\b|\bmale\b/.test(text)) {
    return "men";
  }

  if (/\bwomen\b|\bwomen's\b|\bwomens\b|\bladies\b|\bfemale\b/.test(text)) {
    return "women";
  }

  return "all";
};

function SimpleDateTimePicker({
  value,
  businessHours,
  stepMinutes = 15,
  onChange,
  isSalon = false,
}) {
  const [date, setDate] = useState(value?.split("T")[0] || "");
  const [time, setTime] = useState(
    value?.includes("T") ? value.split("T")[1] : "",
  );

  const [showCalendar, setShowCalendar] = useState(false);
  const [showTimes, setShowTimes] = useState(false);

  const [calendarPosition, setCalendarPosition] = useState("below");
  const [timePosition, setTimePosition] = useState("below");

  const calendarRef = useRef(null);
  const timeRef = useRef(null);

  const today = new Date();

  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  const selectedDate = date ? new Date(`${date}T00:00:00`) : null;

  const [viewDate, setViewDate] = useState(selectedDate || new Date());

  useEffect(() => {
    if (!value) return;

    const nextDate = value.split("T")[0];
    const nextTime = value.includes("T") ? value.split("T")[1] : "";

    setDate(nextDate);
    setTime(nextTime);

    if (nextDate) {
      setViewDate(new Date(`${nextDate}T00:00:00`));
    }
  }, [value]);

  /* =======================================================
     OUTSIDE CLICK
  ======================================================= */

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (calendarRef.current && !calendarRef.current.contains(event.target)) {
        setShowCalendar(false);
      }

      if (timeRef.current && !timeRef.current.contains(event.target)) {
        setShowTimes(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  /* =======================================================
     POPUP POSITIONING
  ======================================================= */

  const calculatePopupPosition = (ref, popupHeight) => {
    if (!ref?.current || typeof window === "undefined") {
      return "below";
    }

    const rect = ref.current.getBoundingClientRect();

    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;

    /*
     * Add a little safety margin so the popup does not touch
     * the very edge of the viewport.
     */
    const safetySpace = 16;

    /*
     * Prefer below when there is enough room.
     *
     * If there isn't enough room below but there is enough
     * room above, open above.
     *
     * Otherwise choose whichever side has more space.
     */
    if (spaceBelow >= popupHeight + safetySpace) {
      return "below";
    }

    if (spaceAbove >= popupHeight + safetySpace) {
      return "above";
    }

    return spaceAbove > spaceBelow ? "above" : "below";
  };

  const openCalendar = () => {
    const position = calculatePopupPosition(calendarRef, 380);

    setCalendarPosition(position);
    setShowCalendar((prev) => !prev);
    setShowTimes(false);
  };

  const openTimes = () => {
    if (!date) return;

    const position = calculatePopupPosition(timeRef, 330);

    setTimePosition(position);
    setShowTimes((prev) => !prev);
    setShowCalendar(false);
  };

  /*
   * Recalculate when the viewport changes.
   * This helps with mobile browser address bars and rotation.
   */
  useEffect(() => {
    if (!showCalendar && !showTimes) return;

    const updatePosition = () => {
      if (showCalendar) {
        setCalendarPosition(calculatePopupPosition(calendarRef, 380));
      }

      if (showTimes) {
        setTimePosition(calculatePopupPosition(timeRef, 330));
      }
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [showCalendar, showTimes]);

  /* =======================================================
     FORMATTERS
  ======================================================= */

  const formatDate = (dateValue) => {
    if (!dateValue) return "Select date";

    return new Date(`${dateValue}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const formatTime = (timeValue) => {
    if (!timeValue) return "Select time";

    const [hours, minutes] = timeValue.split(":").map(Number);

    const period = hours >= 12 ? "PM" : "AM";
    const displayHour = hours % 12 || 12;

    return `${displayHour}:${String(minutes).padStart(2, "0")} ${period}`;
  };

  const toMinutes = (timeValue) => {
    const [hours, minutes] = String(timeValue || "00:00")
      .split(":")
      .map(Number);

    return hours * 60 + minutes;
  };

  /* =======================================================
     TIME SLOTS
  ======================================================= */

  /*
   * Resolve the shifts for the selected date from per-day business hours
   * (main shift split around an optional break, plus an optional second
   * shift). Closed days get no slots.
   */
  const dayShifts = useMemo(
    () => getDayShifts(businessHours, date || todayString),
    [businessHours, date, todayString],
  );

  const slots = [];

  if (dayShifts.length) {
    for (const shift of dayShifts) {
      const startMinutes = toMinutes(shift.open);
      const endMinutes = toMinutes(shift.close);

      for (
        let current = startMinutes;
        current < endMinutes;
        current += stepMinutes
      ) {
        const hours = Math.floor(current / 60);
        const minutes = current % 60;

        slots.push(
          `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
        );
      }
    }

    slots.sort();
  }

  const availableSlots =
    date === todayString
      ? slots.filter((slot) => {
          const now = new Date();

          const currentMinutes =
            now.getHours() * 60 +
            Math.ceil(now.getMinutes() / stepMinutes) * stepMinutes;

          return toMinutes(slot) >= currentMinutes;
        })
      : slots;

  /*
   * True when the picked date is explicitly marked closed - drives the
   * closed-store message in the time popup.
   */
  const isClosedDaySelected = useMemo(() => {
    if (!date || !businessHours) return false;

    const day = businessHours[getDayKey(date)];

    return Boolean(day && typeof day === "object" && day.closed === true);
  }, [date, businessHours]);

  /* =======================================================
     DATE SELECTION
  ======================================================= */

  const handleSelectDate = (selected) => {
    const year = selected.getFullYear();

    const month = String(selected.getMonth() + 1).padStart(2, "0");

    const day = String(selected.getDate()).padStart(2, "0");

    const newDate = `${year}-${month}-${day}`;

    setDate(newDate);
    setShowCalendar(false);

    if (time) {
      onChange(`${newDate}T${time}`);
    } else {
      onChange(newDate);
    }
  };

  /* =======================================================
     TIME SELECTION
  ======================================================= */

  const handleSelectTime = (selectedTime) => {
    setTime(selectedTime);
    setShowTimes(false);

    if (date) {
      onChange(`${date}T${selectedTime}`);
    }
  };

  /* =======================================================
     CALENDAR
  ======================================================= */

  const monthStart = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);

  const monthEnd = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0);

  const startDay = monthStart.getDay();
  const daysInMonth = monthEnd.getDate();

  const calendarDays = [];

  for (let i = 0; i < startDay; i++) {
    calendarDays.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    calendarDays.push(
      new Date(viewDate.getFullYear(), viewDate.getMonth(), day),
    );
  }

  const isSameDay = (a, b) => {
    if (!a || !b) return false;

    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  };

  const canGoPrevious =
    viewDate.getFullYear() > today.getFullYear() ||
    (viewDate.getFullYear() === today.getFullYear() &&
      viewDate.getMonth() > today.getMonth());

  const changeMonth = (offset) => {
    setViewDate(
      new Date(viewDate.getFullYear(), viewDate.getMonth() + offset, 1),
    );
  };

  return (
    <div className="sm:col-span-2">
      <Label>
        {isSalon ? "Appointment date & time" : "Scheduled date & time"}
      </Label>

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {/* =================================================
            DATE
        ================================================= */}

        <div ref={calendarRef} className="relative">
          <button
            type="button"
            onClick={openCalendar}
            className={`flex h-14 w-full items-center rounded-xl border px-4 text-left transition-all ${
              showCalendar
                ? "border-primary bg-background ring-4 ring-primary/10"
                : "border-input bg-background hover:bg-secondary/50"
            }`}
          >
            <div className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100">
              <CalendarDays className="h-4 w-4 text-neutral-700" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Date
              </div>

              <div
                className={`mt-0.5 text-sm font-bold ${ date ? "text-neutral-900" : "text-neutral-400" }`}
              >
                {formatDate(date)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${ showCalendar ? "rotate-180" : "" }`}
            />
          </button>

          {showCalendar && (
            <div
              className={`absolute left-0 z-50 w-[calc(100vw-32px)] max-w-[360px] rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl ${ calendarPosition === "above" ? "bottom-full mb-2" : "top-full mt-2" }`}
            >
              {/* Calendar header */}
              <div className="mb-4 flex items-center justify-between">
                <button
                  type="button"
                  disabled={!canGoPrevious}
                  onClick={() => changeMonth(-1)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${ canGoPrevious ? "hover:bg-neutral-100" : "cursor-not-allowed text-neutral-300" }`}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div className="text-sm font-black text-neutral-900">
                  {viewDate.toLocaleDateString("en-IN", {
                    month: "long",
                    year: "numeric",
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-neutral-100"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              {/* Week names */}
              <div className="mb-2 grid grid-cols-7">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <div
                      key={day}
                      className="py-2 text-center text-[10px] font-bold uppercase text-neutral-400"
                    >
                      {day}
                    </div>
                  ),
                )}
              </div>

              {/* Calendar dates */}
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((calendarDate, index) => {
                  if (!calendarDate) {
                    return <div key={`empty-${index}`} />;
                  }

                  const dateOnly = new Date(
                    calendarDate.getFullYear(),
                    calendarDate.getMonth(),
                    calendarDate.getDate(),
                  );

                  const todayOnly = new Date(
                    today.getFullYear(),
                    today.getMonth(),
                    today.getDate(),
                  );

                  const isPast = dateOnly.getTime() < todayOnly.getTime();

                  const selected = isSameDay(calendarDate, selectedDate);

                  const isToday = isSameDay(calendarDate, today);

                  /*
                   * Days the store is closed can't be picked. "todayString"
                   * keeps the picker stable across renders.
                   */
                  const dateKey = [
                    calendarDate.getFullYear(),
                    String(calendarDate.getMonth() + 1).padStart(2, "0"),
                    String(calendarDate.getDate()).padStart(2, "0"),
                  ].join("-");

                  const isClosedDay = !getDayShifts(businessHours, dateKey)
                    .length;

                  const disabled = isPast || isClosedDay;

                  return (
                    <button
                      key={calendarDate.toISOString()}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelectDate(calendarDate)}
                      className={`relative flex aspect-square items-center justify-center rounded-xl text-sm font-semibold transition-all ${
                        selected
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : isToday
                            ? "bg-secondary text-secondary-foreground"
                            : disabled
                              ? "cursor-not-allowed text-muted-foreground/40"
                              : "text-foreground hover:bg-secondary/80"
                      }`}
                    >
                      {calendarDate.getDate()}

                      {isToday && !selected && (
                        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-neutral-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setViewDate(new Date());
                  handleSelectDate(new Date());
                }}
                className="mt-4 w-full rounded-xl border border-neutral-200 py-2.5 text-xs font-bold text-neutral-700 transition hover:bg-neutral-50"
              >
                Today
              </button>
            </div>
          )}
        </div>

        {/* =================================================
            TIME
        ================================================= */}

        <div ref={timeRef} className="relative">
          <button
            type="button"
            disabled={!date}
            onClick={openTimes}
            className={`flex h-14 w-full items-center rounded-xl border px-4 text-left transition-all ${
              showTimes
                ? "border-primary bg-background ring-4 ring-primary/10"
                : "border-input bg-background hover:bg-secondary/50"
            } ${!date ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <div className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100">
              <Clock3 className="h-4 w-4 text-neutral-700" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Time
              </div>

              <div
                className={`mt-0.5 text-sm font-bold ${ time ? "text-neutral-900" : "text-neutral-400" }`}
              >
                {formatTime(time)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${ showTimes ? "rotate-180" : "" }`}
            />
          </button>

          {showTimes && (
            <div
              className={`absolute left-0 z-50 w-full overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl ${ timePosition === "above" ? "bottom-full mb-2" : "top-full mt-2" }`}
            >
              <div className="border-b px-4 py-3">
                <div className="text-sm font-bold text-neutral-900">
                  Select a time
                </div>

                <div className="mt-0.5 text-xs text-neutral-400">
                  Available during business hours
                </div>
              </div>

              <div className="max-h-[min(18rem,60vh)] overflow-y-auto p-2">
                <div className="grid grid-cols-2 gap-1">
                  {availableSlots.map((slot) => {
                    const selected = time === slot;

                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => handleSelectTime(slot)}
                        className={`flex items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold transition ${
                          selected
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-foreground hover:bg-secondary/80"
                        }`}
                      >
                        {formatTime(slot)}

                        {selected && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>

                {!availableSlots.length && (
                  <div className="px-4 py-8 text-center">
                    <Clock3 className="mx-auto h-6 w-6 text-neutral-300" />

                    <p className="mt-2 text-sm font-medium text-neutral-500">
                      {isClosedDaySelected
                        ? "Store is closed on this day"
                        : "No time slots available"}
                    </p>

                    <p className="mt-1 text-xs text-neutral-400">
                      {isClosedDaySelected
                        ? `We're closed every ${DAY_LABELS[getDayKey(date)] || "this day"}. Please pick another date.`
                        : "Please select another date"}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CartPage() {
  const { slug } = useParams();

  /*
   * The gate in front of the submit button. Only `openSoftLogin` is needed
   * here - the session it hands back arrives as a callback argument, because
   * the token has to reach `placeOrder` in the same tick and state does not
   * get there in time.
   */
  const { openSoftLogin } = useStorefrontSession();

  /*
   * Outlet choice made on the storefront (localStorage, per slug).
   * Sent along at checkout so the order lands on the right branch.
   */
  const [outletId, setOutletId] = useState(null);

  useEffect(() => {
    if (!slug) return;

    try {
      setOutletId(localStorage.getItem(`indocia-outlet-${slug}`) || null);
    } catch {
      setOutletId(null);
    }
  }, [slug]);
  const router = useRouter();

  const [tenant, setTenantData] = useState(null);

  const { items, updateQty, removeItem, clear } = useCart();

  const [mode, setMode] = useState("pickup");

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    tableNumber: "",
    notes: "",
    occasion: "",
    scheduledAt: "",
    googleMapsUrl: "",
    /*
     * How the customer chose to settle - "whatsapp" (confirm/pay in chat)
     * or "cod" (cash on delivery). Only offered when the business has
     * switched COD on; see resolvePaymentSettings.
     */
    paymentMethod: "whatsapp",
  });

  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  const [imageError, setImageError] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(false);

  /*
   * Logged-in customer (if any) - prefills the contact form and links
   * the order to their account for history / wallet / loyalty.
   */
  const [customerAuth, setCustomerAuth] = useState(null);

  /*
   * The customer's saved addresses, kept in sync with the profile. The default
   * one prefills the delivery address; the rest are offered as one-tap picks so
   * a returning shopper never re-types an address they already saved.
   */
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [savingAddress, setSavingAddress] = useState(false);

  /*
   * Wallet + loyalty options at checkout (wallet module plans only).
   */
  const [wallet, setWallet] = useState(null);
  const [useWallet, setUseWallet] = useState(false);
  const [usePoints, setUsePoints] = useState(false);
  const [useMembership, setUseMembership] = useState(false);

  /*
   * Active membership (display estimate only - the server re-computes
   * the scope-aware amount and its eligible items at checkout).
   */
  const [myMembership, setMyMembership] = useState(null);

  /*
   * Has the server asked for a name?
   *
   * The name is a label on the phone, and a label the store already holds
   * should never be typed twice - worse, typing it lets one person's order be
   * filed under a spelling their account doesn't use. So it isn't asked for
   * up front: the phone is submitted on its own, and /api/checkout either
   * takes the name from the account or answers 400 `name_required`, which is
   * the only thing that reveals this field.
   *
   * There is deliberately no client-side check for whether the number is on
   * file. That question was asked here before, and asking it made the form
   * announce "we already have your details" to anyone who typed a number -
   * including someone who simply mistyped and landed on a real customer. The
   * phone is not a credential, so the form has nothing to say about it until
   * the number is proved.
   */
  const [nameAsked, setNameAsked] = useState(false);

  /*
   * A signed-in customer already has both fields answered, so they aren't
   * shown at all. The number comes from the verified token, which is the
   * whole reason /api/checkout trusts it over anything typed here.
   */
  const isLinked = Boolean(
    customerAuth?.token && customerAuth?.customer?.phone,
  );

  /*
   * Service businesses (salon, spa, pet grooming) take appointments rather
   * than deliveries.
   */
  const isSalon = isServiceTemplate(tenant?.template);

  /*
   * Whether the storefront caps the order with a date and time at all.
   *
   * Order shops (restaurants, groceries, retail) either serve on the spot or
   * dispatch immediately, so asking for a slot was noise; only businesses
   * that run on a chosen time offer the picker. See supportsScheduling.
   */
  const canSchedule = supportsScheduling(tenant?.template);

  /*
   * Whether to mark a line as Veg/Non-Veg or Men/Women is an
   * industry-level decision. See lib/storefront-settings.js.
   */
  const productLabel = resolveProductLabel(tenant || {});

  /*
   * Checkout payment options the business has enabled. COD is opt-in per
   * tenant; when it is off the cart never shows the choice and the order
   * keeps the default "whatsapp" method.
   */
  const cod = resolvePaymentSettings(tenant || {}).cod;

  /*
   * Cart WhatsApp options from Settings -> Payments. The enquiry button is a
   * separate, order-free action; `redirectToWhatsApp` only controls whether
   * the order flow also opens WhatsApp once the order exists.
   */
  const whatsappSettings = useMemo(
    () => resolveWhatsappSettings(tenant || {}),
    [tenant],
  );

  /*
   * Storefront checkout follows the same order types the tenant selected in
   * Settings -> Store. Businesses that have never opened that setting keep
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
   */
  useEffect(() => {
    if (!storefrontModes.includes(mode)) {
      setMode(defaultStorefrontMode);
    }
  }, [defaultStorefrontMode, mode, storefrontModes]);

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

  useEffect(() => {
    if (!tenant) return;

    setMode(orderConfig.defaultMode);
  }, [tenant]);

  /*
   * Wallet, points and membership - the checkout toggles only a session can
   * show.
   *
   * Split out of the prefill effect below because a guest who verifies their
   * number at the submit button gets a session without a page load. Without
   * this, their wallet balance and membership discount would first appear on
   * their *next* visit, on an order they are placing right now.
   */
  /*
   * Returns a promise, so the submit path can *wait* for the figures to land
   * before sending the request that uses them. Without the await, a guest who
   * verified their number at the submit button would place the order (and pay
   * for it on a fresh wallet debit) a few hundred milliseconds before the
   * balance their toggles depend on had arrived - the very "next-visit" bug
   * this was split out to prevent.
   */
  const loadCustomerExtras = useCallback(
    (token) => {
      if (!token) return Promise.resolve();

      /*
       * Load wallet/points summary for checkout options.
       */
      const walletPromise = fetch("/api/customer/wallet", {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.wallet) return;

          setWallet(data.wallet);

          /*
           * A redeemer customer's signup bonus is applied to this order by the
           * server whether or not they tick anything. Pre-ticking the toggle
           * here is not what makes that happen - it only means the reduction
           * shows up in the total they are about to confirm, with a reason,
           * instead of arriving as an unexplained debit later.
           *
           * Unticking it sends couponBonusOptOut, which is the only way to
           * keep the bonus in the wallet for next time.
           */
          if (Number(data.wallet.couponBonus?.amount || 0) > 0) {
            setUseWallet(true);
          }
        })
        .catch(() => {});

      /*
       * Load the active membership for the display-only discount line.
       */
      const membershipPromise = fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.myMembership) setMyMembership(data.myMembership);
        })
        .catch(() => {});

      return Promise.all([walletPromise, membershipPromise]);
    },
    [slug],
  );

  /*
   * Prefill the form from the logged-in customer's saved profile.
   */
  useEffect(() => {
    if (!slug) return;

    const stored = getStoredCustomer(slug);

    if (!stored?.customer) return;

    setCustomerAuth(stored);

    const storedAddresses = normalizeAddresses(stored.customer.addresses);

    setSavedAddresses(storedAddresses);

    const defaultAddress = getDefaultAddress(storedAddresses);

    /*
     * The session wins over anything restored from a previous cart, and not
     * the other way round.
     *
     * It used to be `prev.phone || stored.customer.phone`, which left a stale
     * restored number in place while the request carried a token for a
     * different one. The order would then be filed under a phone the account
     * has never heard of, and /api/checkout rejects it as phone_mismatch -
     * the customer is signed in and still cannot order, for a reason that
     * looks like an application bug.
     *
     * Address still prefers the restored value: it is not part of identity,
     * and a half-filled delivery address is worth keeping. Failing that, the
     * account's default address is used.
     */
    setForm((prev) => ({
      ...prev,
      name: stored.customer.name || prev.name || "",
      phone: stored.customer.phone || prev.phone || "",
      address: prev.address || defaultAddress?.line || "",
    }));

    loadCustomerExtras(stored.token);
  }, [slug, loadCustomerExtras]);

  /*
   * Persist the address currently typed at checkout into the account, so the
   * next order prefills it. Uses the same PATCH the profile editor uses, and
   * refuses (quietly) to add a duplicate of an address already on file.
   */
  const saveAddressToProfile = async () => {
    const stored = getStoredCustomer(slug);

    const line = form.address.trim();

    if (!stored?.token) {
      toast.error("Please sign in again to save this address");
      return;
    }

    if (!line) {
      toast.error("Enter the address first");
      return;
    }

    const next = normalizeAddresses([
      ...savedAddresses,
      {
        id: newAddressId(),
        label: "",
        line,
        isDefault: savedAddresses.length === 0,
      },
    ]);

    setSavingAddress(true);

    try {
      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${stored.token}`,
        },
        body: JSON.stringify({ addresses: next }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Could not save the address");

      const saved = normalizeAddresses(data.customer?.addresses);

      setSavedAddresses(saved);

      if (data.customer) {
        storeCustomerSession(slug, {
          accessToken: stored.token,
          customer: data.customer,
        });

        setCustomerAuth({ token: stored.token, customer: data.customer });
      }

      toast.success("Address saved to your account");
    } catch (error) {
      toast.error(error.message || "Could not save the address");
    } finally {
      setSavingAddress(false);
    }
  };

  const handleGetCurrentLocation = async () => {
    try {
      setLoadingLocation(true);

      const location = await getCurrentLocation();

      setForm((prev) => ({
        ...prev,
        address: location.address,
        googleMapsUrl: location.googleMapsUrl,
      }));
    } catch (error) {
      console.error("Failed to get current location:", error);
    } finally {
      setLoadingLocation(false);
    }
  };

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  const deliveryFee =
    tenant && !isSalon && mode === "delivery"
      ? Number(tenant.deliveryFee || 0)
      : 0;

  const total = subtotal + deliveryFee;

  /*
   * Membership discount (display only - the server re-computes the
   * scope-aware discount and enforces the per-share cap at checkout).
   * Estimate: plan percentage on the subtotal, capped at the member's
   * remaining balance.
   */
  const membershipDiscount =
    customerAuth && myMembership && Number(myMembership.remaining || 0) > 0
      ? Math.min(
          Math.round(
            (Number(myMembership.discountPercent || 0) / 100) * subtotal,
          ),
          Number(myMembership.remaining || 0),
        )
      : 0;

  /*
   * Membership is opt-in (mirroring the wallet/points toggles): the
   * discount only enters the totals when the member ticks the box.
   * The server re-checks eligibility (scope) authoritatively.
   */
  const totalAfterMembership = Math.max(
    0,
    total - (useMembership ? membershipDiscount : 0),
  );

  /*
   * Points + wallet math (display only - the server re-computes and
   * enforces everything authoritatively at checkout).
   */
  const pointsValue =
    usePoints && wallet
      ? Math.min(
          Number(wallet.points || 0) * Number(wallet.pointValue || 1),
          totalAfterMembership,
        )
      : 0;

  const walletApplied =
    useWallet && wallet
      ? Math.min(
          Number(wallet.balance || 0),
          Math.max(0, totalAfterMembership - pointsValue),
        )
      : 0;

  const payable = Math.max(
    0,
    totalAfterMembership - pointsValue - walletApplied,
  );

  const belowMin =
    tenant &&
    !isSalon &&
    mode === "delivery" &&
    subtotal < Number(tenant.minOrder || 0);

  /* =========================================================
     IDENTITY GATE
     ========================================================= */

  /*
   * Prove the number before the order goes out.
   *
   * The sheet opens here rather than after a rejection. /api/checkout answers
   * 409 `otp_required` whenever the number already belongs to an account,
   * which meant a first-time guest and a returning customer got visibly
   * different treatment for the same button press - and only the second was
   * told why. Gating up front gives everyone the same step, and the 409
   * handling further down now only fires for a session that went stale while
   * the cart was open.
   *
   * The name is not asked for here, and that is deliberate. The sheet collects
   * it only after the number has been proved, and only when the account turns
   * out to have none. Asking earlier tells anyone who mistyped into a real
   * customer's number that it was one.
   */
  const askForVerification = (phone) => {
    openSoftLogin({
      initialPhone: phone || form.phone || "",
      reason: isSalon
        ? "Verify your number to book your appointment."
        : "Verify your number to place your order.",

      onVerified: ({ token, customer }) =>
        withVerifiedSession({ token, customer }),
    });
  };

  /*
   * Carry on with a session the customer has just proved.
   *
   * The token is handed to `placeOrder` as an argument rather than left to
   * arrive through `customerAuth`.
   *
   * `setCustomerAuth` does not change `customerAuth` until React re-renders,
   * and this continues in the same tick - so a retry that read the state, the
   * obvious way to write it, sends no Authorization header at all. The server
   * sees an existing number with no token, answers 409 `otp_required` a second
   * time, and the sheet reopens and re-sends the SMS. Clicking the button
   * again repeats exactly that, which reads to the customer as a dead button.
   */
  const withVerifiedSession = async ({ token, customer }) => {
    setCustomerAuth({ token, customer });

    setNameAsked(false);

    /*
     * Identity is the session's, not the form's, so the verified number wins
     * over whatever was sitting in the field before.
     */
    setForm((prev) => ({
      ...prev,
      name: customer?.name || prev.name || "",
      phone: customer?.phone || prev.phone || "",
    }));

    /*
     * This customer may have a wallet balance and an active membership that
     * were invisible a moment ago, and both change what they are about to be
     * charged. Reload them now rather than on their next visit.
     */
    await loadCustomerExtras(token);

    await placeOrder({ authToken: token, customer });
  };

  /*
   * The submit button.
   *
   * A signed-in customer goes straight through. Everyone else proves their
   * number first and the order goes out the moment it checks out - there is no
   * second confirmation click, because the form and the WhatsApp message are
   * already filled in by then.
   */
  const handlePlaceOrder = () => {
    if (placingRef.current) return;

    if (!customerAuth?.token) {
      return askForVerification(form.phone);
    }

    return placeOrder();
  };

  /*
   * Enquiry is deliberately a different kind of action from checkout:
   * no verification, no /api/checkout call, no stock change and no clearing
   * of the cart. It only opens a WhatsApp chat with the cart details so the
   * business can discuss customisation first.
   */
  const sendEnquiry = () => {
    if (!tenant || !items.length) return;

    const itemLines = items
      .map((item) => {
        const details = [];

        if (item.variantLabel) details.push(item.variantLabel);

        const addons = Array.isArray(item.addons)
          ? item.addons
              .map((addon) =>
                typeof addon === "string" ? addon : addon?.name || addon?.label,
              )
              .filter(Boolean)
          : [];

        if (addons.length) details.push(addons.join(", "));

        if (item.cakeMessage) details.push(`"${item.cakeMessage}"`);

        const suffix = details.length ? ` (${details.join(", ")})` : "";

        return `${Number(item.qty || 0)} × ${item.name || "Item"}${suffix} — ${inr(
          Number(item.unitPrice || 0) * Number(item.qty || 0),
        )}`;
      })
      .join("\n");

    const message = formatEnquiryWhatsAppMessage(
      whatsappSettings.enquiry.message,
      {
        storeName: tenant.name,
        items: itemLines,
        total: inr(total),
        name: customerAuth?.customer?.name || form.name || "",
        phone: normalizePhone(
          form.phone || customerAuth?.customer?.phone || "",
        ),
        notes: form.notes || "",
        mode: orderConfig.labels[mode] || "",
      },
    );

    openExternalUrl(buildWhatsAppUrl(tenant.whatsappNumber, message));
  };

  const placeOrder = async ({ authToken, customer } = {}) => {
    if (placingRef.current) return;

    /*
     * The token the request carries, resolved here rather than read at each
     * use. `authToken` is how the soft-login sheet hands over a token it has
     * only just received - see `withVerifiedSession` for why that cannot go
     * through state.
     */
    const token = authToken || customerAuth?.token;

    /*
     * Who the order is for, for the same reason.
     *
     * `withVerifiedSession` cannot rely on the form having caught up: it calls
     * this in the same tick as its `setForm`, so `form.phone` is still whatever
     * was typed before the sheet opened - empty, if the customer had not
     * touched the field at all, which is the normal case. Reading it would fail
     * the validation below with "enter a valid phone number" for a customer who
     * had just proved exactly that.
     *
     * A verified identity also outranks the field by definition. This is the
     * same preference the server applies when a token is present, which is why
     * `phone_mismatch` exists at all - sending the stale form value alongside a
     * token for a different number is how that error gets triggered at all.
     */
    const linked = customer || customerAuth?.customer || null;

    const identity = {
      name: linked?.name || form.name,
      phone: linked?.phone || form.phone,
      address: form.address,
      tableNumber: form.tableNumber,
      googleMapsUrl: form.googleMapsUrl,
    };

    if (!tenant) {
      return toast.error("Please wait while the store is loading");
    }

    if (!items.length) {
      return toast.error(isSalon ? "No services selected" : "Cart is empty");
    }

    if (!identity.phone) {
      return toast.error("Phone number is required");
    }

    /*
     * PhoneInput emits E.164 (+919876543210), while older sessions and DB
     * rows still hold the legacy 10-digit Indian form. Validate through the
     * same helper the checkout API uses so either shape passes, and send the
     * canonical value to keep orders/customer records consistent.
     */
    const cleanPhone = normalizePhone(identity.phone);

    if (!cleanPhone) {
      return toast.error("Please enter a valid phone number");
    }

    /*
     * A name is required only once the server has said this order has none -
     * it keeps its own and would use that, or refuse with 400 `name_required`.
     *
     * Checking it any earlier asks a returning customer to re-type a label
     * the store already holds, and the new spelling is what their order gets
     * filed under. So the field stays hidden until `name_required` reveals
     * it, and this guard only ever runs on a second submit with the field
     * visible.
     */
    if (nameAsked && !identity.name?.trim()) {
      return toast.error("Please enter your name");
    }

    if (!isSalon && mode === "delivery" && !form.address) {
      return toast.error("Delivery address is required");
    }

    if (!isSalon && mode === "dine-in" && !form.tableNumber.trim()) {
      return toast.error("Table number is required");
    }

    /*
     * A time is only required where the appointment is the product -
     * salons and spas. Everything else either has no picker or treats the
     * slot as a preference.
     */
    if (isSalon && (!form.scheduledAt || !form.scheduledAt.includes("T"))) {
      return toast.error("Appointment date and time is required");
    }

    if (belowMin) {
      return toast.error(`Minimum order is ${inr(tenant.minOrder)}`);
    }

    placingRef.current = true;
    setPlacing(true);

    try {
      const checkoutMode = isSalon ? "appointment" : mode;

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          tenantSlug: slug,

          ...(outletId ? { outletId } : {}),

          ...(token && (useWallet || usePoints)
            ? {
                walletApplied: useWallet ? walletApplied : 0,
                pointsRedeemed: usePoints ? Number(wallet?.points || 0) : 0,
              }
            : {}),

          /*
           * Sent whenever a coupon bonus is held, not only when one of the
           * toggles above is on. Unticking the wallet is how a customer keeps
           * their bonus for the next order, and this is the only signal that
           * says so - without it the server applies the bonus they just
           * declined, and the total they confirmed is not the total they
           * were charged.
           */
          ...(token && Number(wallet?.couponBonus?.amount || 0) > 0
            ? { couponBonusOptOut: !useWallet }
            : {}),

          ...(token ? { applyMembership: useMembership } : {}),

          customer: {
            name: identity.name,
            phone: cleanPhone,
            address: isSalon ? "" : identity.address,
            tableNumber:
              !isSalon && mode === "dine-in" ? identity.tableNumber.trim() : "",
            googleMapsUrl: isSalon ? "" : identity.googleMapsUrl || "",
          },

          mode: checkoutMode,

          scheduledAt: form.scheduledAt,
          occasion: form.occasion,
          notes: form.notes,

          /*
           * Only meaningful when the business offers COD; otherwise the
           * default is sent and the server stores it. The server re-checks
           * against the tenant's settings so a hand-rolled request cannot
           * pick an option the business never enabled.
           */
          paymentMethod: cod.enabled ? form.paymentMethod : "whatsapp",

          cakeMessage: isSalon
            ? null
            : items.find((i) => i.cakeMessage)?.cakeMessage || null,

          items: items.map((i) => ({
            productId: i.productId,
            name: i.name,
            qty: i.qty,
            unitPrice: i.unitPrice,
            variantLabel: i.variantLabel,
            addons: i.addons,
            cakeMessage: isSalon ? null : i.cakeMessage,
            diet: isSalon ? undefined : i.diet,
            serviceType: isSalon
              ? i.serviceType || detectServiceType(i)
              : undefined,
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        /*
         * The server is asking for proof of this number before it will
         * attach the order to the account it belongs to. Not an error -
         * open the OTP step and let the retry carry the token.
         */
        if (res.status === 409 && data.code === "otp_required") {
          /*
           * A stale session: this page thought it was signed in as one number
           * and the server disagreed. Re-open the sheet for the number actually
           * typed - the same path the submit button takes when nobody is signed
           * in at all, so there is one way to prove a number here and one place
           * the retry comes from.
           */
          askForVerification(form.phone);

          return;
        }

        /*
         * The server wants a name for this order, which is the only thing
         * that reveals the field. No message about why - whether the number
         * is new or just unlinked is not something this page can say before
         * the number is proved.
         */
        if (res.status === 400 && data.code === "name_required") {
          setNameAsked(true);
          toast.error("Please enter your name");

          return;
        }

        /*
         * Signed in as one number, ordering with another. The server refuses
         * rather than attaching the order to whichever it guessed.
         *
         * Unreachable while the two fields are hidden, since a signed-in
         * customer's `form.phone` is their token's phone - kept as a plain
         * toast because a stale stored session can still outlive the
         * prefill, and an error the customer can read beats a silent no-op.
         */
        if (res.status === 409 && data.code === "phone_mismatch") {
          toast.error(
            data.error ||
              "That number is not the one you're signed in with. Unlink and try again.",
          );

          return;
        }

        throw new Error(data.error || "Failed to create order");
      }

      const createdOrder = {
        ...(data.order || {}),

        items:
          data.order?.items ||
          items.map((i) => ({
            productId: i.productId,
            name: i.name,
            qty: i.qty,
            unitPrice: i.unitPrice,
            variantLabel: i.variantLabel,
            addons: i.addons,
            cakeMessage: isSalon ? null : i.cakeMessage,
            serviceType: isSalon
              ? i.serviceType || detectServiceType(i)
              : undefined,
          })),

        subtotal: data.order?.subtotal ?? subtotal,

        deliveryFee: data.order?.deliveryFee ?? deliveryFee,

        total: data.order?.total ?? total,

        id: data.order?.id || data.orderId || data.id || null,
      };

      /*
       * The confirmation lives on the account page from here.
       *
       * It used to be a full-page success screen owned by this file. That
       * meant a customer who ordered as a guest had no history to return to:
       * the only record of what they bought was one screen, reachable only
       * until they left it. Every order is now attached to a verified account,
       * so the account's Orders tab carries the confirmation - and the
       * WhatsApp button - above the history it joins.
       */
      writeStoredOrderSuccess(slug, {
        kind: "order",

        orderId: data.order?.id || data.orderId || data.id || null,

        whatsappUrl: data.whatsappUrl || null,

        mode: checkoutMode,

        isSalon,

        total: createdOrder.total ?? total,

        itemCount: (createdOrder.items || []).reduce(
          (sum, item) => sum + Number(item.qty || 0),
          0,
        ),

        items: (createdOrder.items || []).map((item) => ({
          name: item.name,
          qty: Number(item.qty || 0),
          unitPrice: Number(item.unitPrice || 0),
          variantLabel: item.variantLabel || null,
        })),

        /*
         * The identity the order was actually placed with, not whatever the
         * form still holds - after a soft login that is the verified account's
         * number and name, not the empty field the customer never touched.
         */
        form: {
          ...form,
          ...identity,
        },
      });

      clear();

      toast.success(
        isSalon
          ? "Appointment created successfully!"
          : "Order created successfully!",
      );

      /*
       * Auto-opening WhatsApp is a business opt-in. The message is still
       * generated and stored either way, so the confirmation can offer an
       * "Open WhatsApp" link when the customer is ready.
       */
      if (whatsappSettings.afterOrder.redirectToWhatsApp && data.whatsappUrl) {
        openExternalUrl(data.whatsappUrl);
      }

      router.push(getTenantUrl(slug, "/account?tab=orders"));
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
          (isSalon ? "Failed to create appointment" : "Failed to create order"),
      );
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  };

  return (
    <div
      className="min-h-screen pb-24 md:pb-6"
      style={{
        background: tenant?.bgTint || "#fafafa",
      }}
    >
      <div className="container mx-auto max-w-5xl px-4 py-6">
        {/* Tenant-independent */}
        <Link
          href={slug ? getTenantUrl(slug, "/") : "/"}
          className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {isSalon ? "Back to salon" : "Continue shopping"}
        </Link>

        {/* Tenant-independent heading */}
        <h1 className="mb-6 text-3xl font-black">
          {isSalon ? "Book your appointment" : "Your order"}
        </h1>

        {items.length === 0 ? (
          <Card className="p-10 text-center">
            <ShoppingBag className="mx-auto h-12 w-12 text-neutral-300" />

            <p className="mt-4 text-muted-foreground">
              {isSalon ? "No services selected" : "Your cart is empty"}
            </p>

            <Link href={slug ? getTenantUrl(slug, "/") : "/"}>
              <Button
                className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                disabled={!tenant}

              >
                {isSalon ? "Browse services" : "Browse menu"}
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {/* CART ITEMS - does not depend on tenant */}
            <div className="space-y-3 md:col-span-2">
              {items.map((i) => (
                <motion.div
                  key={i.lineId}
                  initial={{
                    opacity: 0,
                    y: 8,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                  }}
                >
                  <Card className="flex gap-4 p-4">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100 p-1">
                      {!i.image || imageError ? (
                        <div className="flex h-full w-full items-center justify-center text-3xl">
                          {i.catIcon || "🍽️"}
                        </div>
                      ) : (
                        <img
                          src={i.image}
                          alt={i.name}
                          className="h-full w-full object-contain"
                          onError={() => setImageError(true)}
                        />
                      )}

                      {productLabel.enabled &&
                        i.diet &&
                        i.diet !== "all" &&
                        (productLabel.kind === "gender" ? (
                          <div className="absolute left-1 top-1 rounded-full bg-white/90 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-700 shadow-sm">
                            {productLabelValueText(tenant, i.diet)}
                          </div>
                        ) : (
                          <div className="absolute left-1 top-1 inline-flex items-center gap-1 rounded-lg bg-white/90 px-[0.15rem] py-[0.15rem] font-semibold text-slate-900 shadow-sm">
                            <DietSymbol
                              diet={normalizeProductValue(i.diet, "diet")}
                              title={productLabelValueText(tenant, i.diet)}
                            />
                          </div>
                        ))}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{i.name}</div>

                      {i.variantLabel && (
                        <div className="text-xs text-muted-foreground">
                          {i.variantLabel}
                        </div>
                      )}

                      {i.addons?.length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          + {i.addons.map((a) => a.name).join(", ")}
                        </div>
                      )}

                      {i.cakeMessage && !isSalon && (
                        <div className="text-xs italic text-muted-foreground">
                          “{i.cakeMessage}”
                        </div>
                      )}

                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center gap-2 rounded-full border px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => updateQty(i.lineId, i.qty - 1)}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>

                          <span className="w-6 text-center text-sm font-bold">
                            {i.qty}
                          </span>

                          <button
                            type="button"
                            onClick={() => updateQty(i.lineId, i.qty + 1)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="font-bold">
                          {inr(Number(i.unitPrice || 0) * Number(i.qty || 0))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(i.lineId)}
                      className="self-start text-neutral-400 transition hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </Card>
                </motion.div>
              ))}

              {/* TENANT DEPENDENT DETAILS */}
              {!tenant ? (
                <Card className="flex min-h-[240px] items-center justify-center p-5">
                  <div className="text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100">
                      <Loader2 className="h-5 w-5 animate-spin text-neutral-600" />
                    </div>

                    <div className="mt-4 text-base font-bold text-neutral-900">
                      Getting things ready…
                    </div>

                    <div className="mt-1 text-sm text-neutral-500">
                      Loved by you, gathered by us.
                    </div>
                  </div>
                </Card>
              ) : (
                <Card className="mt-6 p-5">
                  <h2 className="mb-4 font-bold">
                    {isSalon ? "Appointment details" : "Order details"}
                  </h2>

                  <div className="mb-4 flex gap-2">
                    {orderConfig.modes.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`flex-1 rounded-lg border-2 py-3 text-sm font-semibold transition ${ mode === m ? "shadow-sm" : "border-neutral-200 bg-white text-neutral-700" }`}
                        style={
                          mode === m
                            ? {
                                background: tenant.primaryColor,
                                borderColor: getReadableTextColor(
                                  tenant.primaryColor,
                                  "#ffffff",
                                ),
                                color: getReadableColor(tenant.primaryColor),
                              }
                            : {}
                        }
                      >
                        <span className="flex items-center justify-center gap-2">
                          <span>{orderConfig.icons[m]}</span>
                          <span>{orderConfig.labels[m]}</span>
                        </span>

                        {isSalon && (
                          <span
                            className={`mt-0.5 block text-[10px] ${ mode === m ? "" : "text-muted-foreground" }`}
                            style={
                              mode === m
                                ? {
                                    color: getReadableColor(
                                      tenant.primaryColor,
                                    ),
                                  }
                                : undefined
                            }
                          >
                            Select your preferred time
                          </span>
                        )}

                        {!isSalon && m === "delivery" && (
                          <span className="mt-0.5 block text-[10px] opacity-80">
                            Contact store
                          </span>
                        )}

                        {!isSalon && m === "dine-in" && (
                          <span className="mt-0.5 block text-[10px] opacity-80">
                            At the restaurant
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {/*
                      A verified session has already answered both questions
                      this form could ask, so it asks neither. The number comes
                      from the token, which is why it cannot be edited here
                      without breaking the identity the order is filed under.
                    */}
                    {isLinked ? (
                      <div className="sm:col-span-2 flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
                        <CircleCheckBig className="h-3.5 w-3.5 text-emerald-600" />

                        <span>
                          Ordering as{" "}
                          <span className="font-medium text-foreground">
                            {customerAuth?.customer?.name || form.phone}
                          </span>{" "}
                          · {form.phone}
                        </span>
                      </div>
                    ) : (
                      <>
                        <div>
                          <Label>Phone*</Label>

                          <PhoneInput
                            value={form.phone}
                            onChange={(value) => {
                              setForm((prev) => ({ ...prev, phone: value }));
                              setNameAsked(false);
                            }}
                            autoComplete="tel"
                          />
                        </div>

                        {/*
                          NAME - revealed only by the server.

                          Sent empty on the first submit. /api/checkout either
                          stamps the order from the account it finds or
                          answers 400 `name_required`, and only that answer
                          puts this field on screen. Nothing here checks
                          whether the number is on file: asking that before
                          the number is proved told anyone who mistyped into a
                          real customer's number that it was one.
                        */}
                        {nameAsked && (
                          <div>
                            <Label>Name*</Label>

                            <Input
                              value={form.name}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  name: e.target.value,
                                }))
                              }
                              placeholder="Your name"
                              autoComplete="name"
                            />
                          </div>
                        )}
                      </>
                    )}

                    {canSchedule && (
                      <SimpleDateTimePicker
                        isSalon={isSalon}
                        value={form.scheduledAt}
                        businessHours={tenant.businessHours}
                        stepMinutes={Math.min(
                          120,
                          Math.max(15, Number(tenant.prepTimeMins) || 15),
                        )}
                        onChange={(value) =>
                          setForm((prev) => ({
                            ...prev,
                            scheduledAt: value,
                          }))
                        }
                      />
                    )}

                    {!isSalon && mode === "dine-in" && (
                      <div className="sm:col-span-2">
                        <Label>Table number*</Label>

                        <Input
                          value={form.tableNumber}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              tableNumber: e.target.value.slice(0, 40),
                            }))
                          }
                          placeholder="Enter the table number shown at your table"
                          className="mt-1.5"
                        />
                      </div>
                    )}

                    {!isSalon && mode === "delivery" && (
                      <div className="sm:col-span-2">
                        <Label>Complete Delivery Address*</Label>

                        {isLinked && savedAddresses.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {savedAddresses.map((address) => {
                              const active =
                                address.line.trim() === form.address.trim();

                              return (
                                <button
                                  key={address.id}
                                  type="button"
                                  onClick={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      address: address.line,
                                    }))
                                  }
                                  className={`max-w-full truncate rounded-full border px-3 py-1 text-xs transition ${ active ? "border-primary bg-primary/10 font-semibold text-primary" : "border-neutral-200 text-muted-foreground hover:bg-neutral-50" }`}
                                  title={address.line}
                                >
                                  {address.label ? `${address.label} · ` : ""}
                                  {shortAddress(address.line, 32)}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="mt-2 space-y-2">
                          <Textarea
                            value={form.address}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                address: e.target.value,
                              }))
                            }
                            rows={3}
                            placeholder="Enter complete address with area, city, state and PIN code"
                          />

                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={handleGetCurrentLocation}
                              disabled={loadingLocation}
                              className="w-full sm:w-auto border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                            >
                              {loadingLocation ? (
                                <>
                                  <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                  Getting location...
                                </>
                              ) : (
                                <>
                                  <MapPin className="mr-2 h-4 w-4" />
                                  Use Current Location
                                </>
                              )}
                            </Button>

                            {isLinked &&
                              form.address.trim() &&
                              !savedAddresses.some(
                                (address) =>
                                  address.line.trim() === form.address.trim(),
                              ) && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={saveAddressToProfile}
                                  disabled={savingAddress}
                                  className="w-full sm:w-auto border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                >
                                  {savingAddress ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  ) : (
                                    <Plus className="mr-2 h-4 w-4" />
                                  )}
                                  Save to my addresses
                                </Button>
                              )}
                          </div>
                        </div>
                      </div>
                    )}

                    {cod.enabled && (
                      <div className="sm:col-span-2">
                        <Label>Payment</Label>

                        <div className="mt-1.5 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                paymentMethod: "whatsapp",
                              }))
                            }
                            className={`rounded-lg border px-3 py-2.5 text-left text-sm transition ${ form.paymentMethod !== "cod" ? "border-primary bg-primary/5 font-semibold text-primary" : "border-neutral-200 text-muted-foreground hover:bg-neutral-50" }`}
                          >
                            Confirm on WhatsApp
                            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                              Pay the business directly
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                paymentMethod: "cod",
                              }))
                            }
                            className={`rounded-lg border px-3 py-2.5 text-left text-sm transition ${ form.paymentMethod === "cod" ? "border-primary bg-primary/5 font-semibold text-primary" : "border-neutral-200 text-muted-foreground hover:bg-neutral-50" }`}
                          >
                            Cash on delivery
                            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                              Pay when you receive the order
                            </span>
                          </button>
                        </div>

                        {cod.note && (
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            {cod.note}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <Label>
                        {isSalon ? "Additional notes" : "Special instructions"}
                      </Label>

                      <Textarea
                        rows={2}
                        value={form.notes}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            notes: e.target.value,
                          }))
                        }
                        maxLength={100}
                        placeholder={
                          isSalon
                            ? "Any preference or special request..."
                            : "Any special instructions..."
                        }
                      />
                    </div>
                  </div>
                </Card>
              )}
            </div>

            {/* SUMMARY */}
            <div>
              <Card className="sticky top-4 p-5">
                <h2 className="mb-3 font-bold">
                  {isSalon ? "Appointment summary" : "Summary"}
                </h2>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>{isSalon ? "Services" : "Subtotal"}</span>

                    <span>{inr(subtotal)}</span>
                  </div>

                  {!isSalon && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>{orderConfig.labels[mode] || "Pickup"}</span>

                      <span>{inr(deliveryFee)}</span>
                    </div>
                  )}

                  {useMembership && membershipDiscount > 0 && (
                    <div className="flex justify-between text-sm font-semibold text-green-700">
                      <span>Membership discount</span>

                      <span>−{inr(membershipDiscount)}</span>
                    </div>
                  )}

                  <div className="flex justify-between border-t pt-2 text-base font-bold">
                    <span>Total</span>

                    <span>{inr(totalAfterMembership)}</span>
                  </div>

                  {/* MEMBERSHIP (opt-in) - logged-in members with balance left */}
                  {customerAuth &&
                    myMembership &&
                    Number(myMembership.remaining || 0) > 0 && (
                      <div className="mt-3 rounded-xl border bg-neutral-50 p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={useMembership}
                              onChange={(e) =>
                                setUseMembership(e.target.checked)
                              }
                              className="h-4 w-4 accent-green-600"
                            />
                            Use membership discount
                          </span>

                          <span className="text-sm font-bold text-green-700">
                            −{inr(membershipDiscount)}
                          </span>
                        </label>

                        <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
                          👑 {myMembership.planName || "Membership"} ·{" "}
                          {inr(myMembership.remaining)} balance left · up to{" "}
                          {inr(membershipDiscount)} off eligible items. It is
                          deducted only when the order is completed.
                        </p>
                      </div>
                    )}

                  {/* WALLET + POINTS (logged-in customers on wallet plans) */}
                  {customerAuth &&
                    wallet &&
                    (Number(wallet.balance) > 0 ||
                      Number(wallet.points) > 0) && (
                      <div className="mt-3 space-y-2 rounded-xl border bg-neutral-50 p-3">
                        {Number(wallet.points) > 0 && (
                          <label className="flex cursor-pointer items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={usePoints}
                                onChange={(e) => setUsePoints(e.target.checked)}
                                className="h-4 w-4 accent-orange-500"
                              />
                              Redeem {wallet.points} points
                            </span>
                            <span className="text-sm font-bold text-green-700">
                              −{inr(pointsValue)}
                            </span>
                          </label>
                        )}

                        {Number(wallet.balance) > 0 && (
                          <label className="flex cursor-pointer items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={useWallet}
                                onChange={(e) => setUseWallet(e.target.checked)}
                                className="h-4 w-4 accent-orange-500"
                              />
                              {Number(wallet.couponBonus?.amount || 0) > 0
                                ? `Apply your coupon bonus (${inr(wallet.couponBonus.amount)})`
                                : `Use wallet (${inr(wallet.balance)})`}
                            </span>
                            <span className="text-sm font-bold text-green-700">
                              −{inr(walletApplied)}
                            </span>
                          </label>
                        )}

                        {Number(wallet.couponBonus?.amount || 0) > 0 && (
                          <div className="text-xs text-muted-foreground">
                            {useWallet
                              ? "Your welcome bonus is covering this order."
                              : "Untick to keep your welcome bonus for your next order."}
                          </div>
                        )}

                        <div className="flex justify-between border-t pt-2 text-sm font-bold">
                          <span>To pay</span>
                          <span>{inr(payable)}</span>
                        </div>
                      </div>
                    )}
                </div>

                {belowMin && (
                  <div className="mt-3 text-xs text-red-600">
                    Minimum order is {inr(tenant.minOrder)}. Add more items.
                  </div>
                )}

                <div className="mt-3 text-xs text-muted-foreground">
                  {!tenant
                    ? "Getting things ready…"
                    : isSalon
                      ? "Choose your preferred appointment date and time."
                      : `Estimated ready in ~${tenant.prepTimeMins || 0} min`}
                </div>

                {whatsappSettings.enquiry.enabled && (
                  <Button
                    disabled={placing || !tenant}
                    onClick={sendEnquiry}
                    className="mt-4 hidden h-12 w-full font-semibold md:inline-flex border border-[#25D366] bg-white text-[#128C4A] hover:bg-[#25D366]/10"
                  >
                    <MessageCircle className="mr-2 h-5 w-5" />
                    Enquiry on WhatsApp
                  </Button>
                )}

                <Button
                  disabled={placing || belowMin || !tenant}
                  onClick={handlePlaceOrder}
                  className="mt-4 hidden h-12 w-full font-semibold md:inline-flex border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

                >
                  {!tenant ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Getting things ready…
                    </>
                  ) : placing ? (
                    <>
                      <span className="mr-2 h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />

                      {isSalon
                        ? "Creating appointment..."
                        : "Creating order..."}
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="mr-2 h-5 w-5" />

                      {orderConfig.submitLabel}
                    </>
                  )}
                </Button>

                {whatsappSettings.enquiry.enabled && (
                  <p className="mt-2 text-center text-xs text-muted-foreground">
                    Enquiry opens WhatsApp with your cart to discuss
                    customisation. No order is created.
                  </p>
                )}

                <p className="mt-2 text-center text-xs text-muted-foreground">
                  {whatsappSettings.afterOrder.redirectToWhatsApp
                    ? isSalon
                      ? "WhatsApp will open automatically after your appointment is created."
                      : "WhatsApp will open automatically after your order is created."
                    : isSalon
                      ? "Your appointment is created instantly. You can open WhatsApp from the confirmation."
                      : "Your order is created instantly. You can open WhatsApp from the confirmation."}
                </p>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/*
        Mobile is a single column, so the summary card's Place Order button
        ends up far below the items. This pins the total and the same action to
        the bottom of the screen instead, replacing the old global bottom bar.
        The in-card button is hidden on phones (md:inline-flex) so there is only
        ever one Place Order control in view.
      */}
      {items.length > 0 && tenant && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] md:hidden">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground">To pay</div>

              <div className="text-base font-black">{inr(payable)}</div>
            </div>

            {whatsappSettings.enquiry.enabled && (
              <Button
                aria-label="Enquiry on WhatsApp"
                disabled={placing || !tenant}
                onClick={sendEnquiry}
                className="h-12 shrink-0 border border-[#25D366] bg-white px-3 font-semibold text-[#128C4A] hover:bg-[#25D366]/10"
              >
                <MessageCircle className="h-4 w-4" />
                <span className="ml-1.5 hidden sm:inline">Enquiry</span>
              </Button>
            )}

            <Button
              disabled={placing || belowMin}
              onClick={handlePlaceOrder}
              className="h-12 shrink-0 px-4 font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 sm:px-6"

            >
              {placing ? (
                <>
                  <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Placing…
                </>
              ) : (
                <>
                  <ShoppingBag className="mr-2 h-4 w-4" />
                  {orderConfig.submitLabel}
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
