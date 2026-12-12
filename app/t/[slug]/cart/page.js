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
  MapPin,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Check,
  ChevronDown,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  clearCartCheckout,
  readCartCheckout,
  writeCartCheckout,
} from "@/lib/cart-checkout";
import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { resolveTeamSettings } from "@/lib/team-settings";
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
import { buildWhatsAppUrl, normalizePhone, openExternalUrl } from "@/lib/phone";

const DAY_LABELS = Object.fromEntries(
  WEEK_DAYS.map(({ key, label }) => [key, label]),
);
import { getReadableTextColor, getReadableColor } from "@/lib/utils";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { normalizeProductValue } from "@/lib/product-types";
import { productLabelValueText } from "@/components/slug/common/product-label";
import DeliveryLocationPicker from "@/components/slug/common/delivery-location-picker";
import { supportsScheduling } from "@/lib/business-capabilities";
import { isServiceTemplate } from "@/lib/product-types";
import { resolvePaymentSettings } from "@/lib/payment-settings";
import { resolveReturnSettings } from "@/lib/return-settings";
import {
  formatEnquiryWhatsAppMessage,
  resolveWhatsappSettings,
} from "@/lib/whatsapp-settings";
import { getStorefrontOrderModes } from "@/lib/pos/industry-config";
import { payForOrder } from "@/lib/order-payment-client";
import {
  evaluateDelivery,
  extractPincode,
  getTenantCoordinates,
  resolveDeliverySettings,
  resolveDeliveryVerificationMode,
} from "@/lib/delivery";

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
                className={`mt-0.5 text-sm font-bold ${date ? "text-neutral-900" : "text-neutral-400"}`}
              >
                {formatDate(date)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${showCalendar ? "rotate-180" : ""}`}
            />
          </button>

          {showCalendar && (
            <div
              className={`absolute left-0 z-50 w-[calc(100vw-32px)] max-w-[360px] rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl ${calendarPosition === "above" ? "bottom-full mb-2" : "top-full mt-2"}`}
            >
              {/* Calendar header */}
              <div className="mb-2 flex items-center justify-between">
                <button
                  type="button"
                  disabled={!canGoPrevious}
                  onClick={() => changeMonth(-1)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${canGoPrevious ? "hover:bg-neutral-100" : "cursor-not-allowed text-neutral-300"}`}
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
                className={`mt-0.5 text-sm font-bold ${time ? "text-neutral-900" : "text-neutral-400"}`}
              >
                {formatTime(time)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${showTimes ? "rotate-180" : ""}`}
            />
          </button>

          {showTimes && (
            <div
              className={`absolute left-0 z-50 w-full overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl ${timePosition === "above" ? "bottom-full mb-2" : "top-full mt-2"}`}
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

function CartPageContent() {
  const { slug } = useParams();

  /*
   * The gate in front of the submit button. Only `openSoftLogin` is needed
   * here - the session it hands back arrives as a callback argument, because
   * the token has to reach `placeOrder` in the same tick and state does not
   * get there in time.
   */
  const { openSoftLogin, openProduct } = useStorefrontSession();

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

  /* Staff offered only when Team & Staff turns the preference on. */
  const [staffList, setStaffList] = useState([]);

  const { items, updateQty, removeItem, clear } = useCart();

  const [mode, setMode] = useState("pickup");

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    addressDetails: "",
    /*
     * Retail-style delivery verification. Food businesses use the coordinates
     * below instead; both flow through evaluateDelivery so the cart and the
     * checkout API apply the same rule.
     */
    pincode: "",
    tableNumber: "",
    notes: "",
    occasion: "",
    staffId: "",
    scheduledAt: "",
    googleMapsUrl: "",
    /*
     * Map/current-location coordinates measure the delivery radius and fee.
     * They survive address edits (for example, adding flat/building details)
     * and reset only when a different saved address is selected.
     */
    latitude: null,
    longitude: null,
    /*
     * How the customer chose to settle - "whatsapp" (confirm/pay in chat)
     * or "cod" (cash on delivery). Only offered when the business has
     * switched COD on; see resolvePaymentSettings.
     */
    paymentMethod: "whatsapp",
  });

  const fullDeliveryAddress = useMemo(
    () =>
      [form.addressDetails.trim(), form.address.trim()]
        .filter(Boolean)
        .join(", "),
    [form.address, form.addressDetails],
  );

  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);

  /*
   * The payment choice is kept in a ref as well as form state so an explicit
   * COD click survives the verification detour: React state has not caught up
   * by the time the just-verified session retries the order in the same tick.
   */
  const paymentMethodRef = useRef("whatsapp");

  /*
   * Store UPI is the payment rail when the business added a UPI ID in Settings
   * -> Payments. After Order Now the customer lands on the order's own
   * checkout URL rather than an in-page popup.
   */
  const [imageError, setImageError] = useState(false);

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
   * Saved addresses are managed inside the delivery details sheet. `useNewAddress`
   * marks a freshly pinned address that is not in the saved list yet.
   */
  const [useNewAddress, setUseNewAddress] = useState(false);
  const [deliveryDetailsOpen, setDeliveryDetailsOpen] = useState(false);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const deliveryDetailsAutoOpenedRef = useRef(false);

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
   * Checkout form persistence.
   *
   * Everything the shopper types here (mode, table number, address,
   * instructions, schedule, wallet/points choices) is saved per store and
   * restored once the page mounts. It is removed after the order is created.
   * Restore runs before the account prefill below, so a signed-in shopper's
   * verified name/phone still win while their own delivery address is kept.
   */
  const restoredCheckoutForRef = useRef(null);
  const [checkoutRestored, setCheckoutRestored] = useState(false);
  const checkoutClearedRef = useRef(false);

  useEffect(() => {
    if (!slug || restoredCheckoutForRef.current === slug) return;

    const stored = readCartCheckout(slug);

    if (stored) {
      if (typeof stored.mode === "string" && stored.mode) {
        setMode(stored.mode);
      }

      if (
        stored.form &&
        typeof stored.form === "object" &&
        !Array.isArray(stored.form)
      ) {
        setForm((prev) => ({ ...prev, ...stored.form }));
      }

      if (typeof stored.useWallet === "boolean") {
        setUseWallet(stored.useWallet);
      }
      if (typeof stored.usePoints === "boolean") {
        setUsePoints(stored.usePoints);
      }
      if (typeof stored.useMembership === "boolean") {
        setUseMembership(stored.useMembership);
      }
      if (typeof stored.useNewAddress === "boolean") {
        setUseNewAddress(stored.useNewAddress);
      }
      if (typeof stored.nameAsked === "boolean") {
        setNameAsked(stored.nameAsked);
      }
    }

    restoredCheckoutForRef.current = slug;
    setCheckoutRestored(true);
  }, [slug]);

  useEffect(() => {
    if (!slug || !checkoutRestored || checkoutClearedRef.current) return;

    writeCartCheckout(slug, {
      mode,
      form,
      useWallet,
      usePoints,
      useMembership,
      useNewAddress,
      nameAsked,
    });
  }, [
    slug,
    checkoutRestored,
    mode,
    form,
    useWallet,
    usePoints,
    useMembership,
    useNewAddress,
    nameAsked,
  ]);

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
   * industry-level decision. See lib/storefront-settings.js.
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

  const toggleInstruction = (instruction) => {
    setForm((prev) => {
      const existing = prev.notes
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);

      const hasInstruction = existing.some(
        (part) => part.toLowerCase() === instruction.toLowerCase(),
      );

      return {
        ...prev,
        notes: hasInstruction
          ? existing
              .filter(
                (part) => part.toLowerCase() !== instruction.toLowerCase(),
              )
              .join(", ")
          : [...existing, instruction].join(", "),
      };
    });
  };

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
   * The checkout trust strip advertises returns only for stores that actually
   * accept them in Settings. The public tenant payload carries this object.
   */
  const returnSettings = useMemo(
    () => resolveReturnSettings(tenant || {}),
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
    setForm((prev) => {
      const useDefaultAddress = !prev.address && defaultAddress;
      const latitude = useDefaultAddress
        ? (defaultAddress.latitude ?? null)
        : prev.latitude;
      const longitude = useDefaultAddress
        ? (defaultAddress.longitude ?? null)
        : prev.longitude;

      return {
        ...prev,
        name: stored.customer.name || prev.name || "",
        phone: stored.customer.phone || prev.phone || "",
        address: prev.address || defaultAddress?.line || "",
        ...(useDefaultAddress
          ? {
              latitude,
              longitude,
              googleMapsUrl:
                latitude != null && longitude != null
                  ? `https://www.google.com/maps?q=${latitude},${longitude}`
                  : "",
            }
          : {}),
      };
    });

    loadCustomerExtras(stored.token);
  }, [slug, loadCustomerExtras]);

  /*
   * Persist the address and its pin, updating an existing entry when the line
   * matches instead of creating a duplicate.
   */
  const saveAddressToProfile = async () => {
    const stored = getStoredCustomer(slug);

    const line = fullDeliveryAddress.trim();

    if (!stored?.token) {
      toast.error("Please sign in again to save this address");
      return false;
    }

    if (!line) {
      toast.error("Enter the address first");
      return false;
    }

    if (needsPinnedDeliveryLocation && !deliveryCoords) {
      toast.error("Pin the delivery location before saving this address");
      return false;
    }

    const existingAddress = savedAddresses.find(
      (address) => address.line.trim() === line,
    );

    if (
      existingAddress &&
      (!deliveryCoords ||
        (existingAddress.latitude === deliveryCoords.latitude &&
          existingAddress.longitude === deliveryCoords.longitude))
    ) {
      toast.info("This address is already saved");
      return true;
    }

    const nextAddresses = existingAddress
      ? savedAddresses.map((address) =>
          address.id === existingAddress.id
            ? { ...address, ...deliveryCoords }
            : address,
        )
      : [
          ...savedAddresses,
          {
            id: newAddressId(),
            label: "",
            line,
            isDefault: savedAddresses.length === 0,
            ...(deliveryCoords || {}),
          },
        ];
    const next = normalizeAddresses(nextAddresses);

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
      return true;
    } catch (error) {
      toast.error(error.message || "Could not save the address");
      return false;
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSelectDeliveryLocation = (location) => {
    setForm((prev) => ({
      ...prev,
      // Always use the newly selected map location
      address: location.address,
      pincode: extractPincode(location.address) || "",
      googleMapsUrl: location.googleMapsUrl,
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
    }));

    setUseNewAddress(true);
    setLocationPickerOpen(false);
  };

  /*
   * Delivery radius / distance pricing. `evaluateDelivery` is the single
   * source of truth for the fee and eligibility, so the summary, the address
   * panel and the checkout guard cannot disagree.
   */
  const deliverySettings = useMemo(
    () => resolveDeliverySettings(tenant || {}),
    [tenant],
  );

  /*
   * Food businesses verify with the customer's location, retail shops with a
   * PIN code. The business can override this in Settings -> Delivery details;
   * "auto" follows its industry.
   */
  const deliveryVerificationMode = useMemo(
    () => resolveDeliveryVerificationMode(tenant || {}, deliverySettings),
    [tenant, deliverySettings],
  );

  const deliveryCoords = useMemo(
    () =>
      form.latitude != null && form.longitude != null
        ? { latitude: form.latitude, longitude: form.longitude }
        : null,
    [form.latitude, form.longitude],
  );

  const deliveryLocationRequired =
    Boolean(getTenantCoordinates(tenant)) &&
    (deliverySettings.radiusKm > 0 ||
      deliverySettings.freeRadiusKm > 0 ||
      deliverySettings.perKmFee > 0);
  const needsPinnedDeliveryLocation =
    deliveryVerificationMode === "geo" || deliveryLocationRequired;

  const matchingSavedAddress = savedAddresses.find(
    (address) => address.line.trim() === fullDeliveryAddress.trim(),
  );
  const shouldSaveDeliveryAddress = Boolean(
    isLinked &&
    Boolean(fullDeliveryAddress.trim()) &&
    (!needsPinnedDeliveryLocation || deliveryCoords) &&
    (!matchingSavedAddress ||
      (deliveryCoords &&
        (matchingSavedAddress.latitude !== deliveryCoords.latitude ||
          matchingSavedAddress.longitude !== deliveryCoords.longitude))),
  );

  /*
   * Retail verification uses the dedicated field, so a blank field cannot be
   * satisfied by digits elsewhere. Food orders use the PIN found in the
   * geocoded address, when the business has also configured a PIN whitelist.
   */
  const deliveryPincode =
    deliveryVerificationMode === "pincode"
      ? form.pincode
      : extractPincode(form.address) || "";

  const deliveryEvaluation = useMemo(
    () =>
      evaluateDelivery({
        tenant: tenant || {},
        address: fullDeliveryAddress,
        coords: deliveryCoords,
        pincode: deliveryPincode,
        settings: deliverySettings,
      }),
    [
      tenant,
      fullDeliveryAddress,
      deliveryCoords,
      deliveryPincode,
      deliverySettings,
    ],
  );
  const displayDeliveryAddress =
    typeof deliveryEvaluation.distanceKm === "number" &&
    fullDeliveryAddress.trim()
      ? `${fullDeliveryAddress} (${deliveryEvaluation.distanceKm} km away)`
      : fullDeliveryAddress;

  /*
   * A saved/default address often already ends in a PIN code. Seed the
   * dedicated field once so a retail customer is not asked to type the same
   * digits twice. Clearing the field afterwards is respected.
   */
  useEffect(() => {
    if (deliveryVerificationMode !== "pincode") return;

    const extracted = extractPincode(form.address);

    if (!extracted) return;

    setForm((prev) => (prev.pincode ? prev : { ...prev, pincode: extracted }));
    /* Deliberately keyed on the address: clearing the field is respected. */
  }, [deliveryVerificationMode, form.address]);

  /*
   * "Switch to pickup" is the tenant's chosen handling for out-of-range
   * delivery addresses. Only auto-switch when pickup is actually offered;
   * otherwise the place-order guard below blocks the delivery.
   */
  useEffect(() => {
    if (isSalon || mode !== "delivery") return;

    if (deliveryEvaluation.action !== "pickup") return;

    if (!storefrontModes.includes("pickup")) return;

    setMode("pickup");

    toast.info(
      "This address is outside our delivery area, so we switched you to pickup.",
    );
  }, [isSalon, mode, deliveryEvaluation.action, storefrontModes]);

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  const deliveryFee =
    tenant && !isSalon && mode === "delivery" ? deliveryEvaluation.fee : 0;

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
   * Payment choice in the checkout sidebar. COD is an explicit opt-in so the
   * UPI sheet is skipped when the customer picks it; every other choice uses
   * the default "whatsapp" method the server treats as pay/confirm directly.
   */
  const selectPaymentMethod = (method) => {
    if (!cod.enabled) return;

    const next = method === "cod" ? "cod" : "whatsapp";

    paymentMethodRef.current = next;
    setForm((prev) => ({ ...prev, paymentMethod: next }));
  };

  /*
   * The submit button.
   *
   * A signed-in customer goes straight through. Everyone else proves their
   * number first and the order goes out the moment it checks out - there is no
   * second confirmation click, because the form and the WhatsApp message are
   * already filled in by then.
   */
  const handlePlaceOrder = (method) => {
    if (placingRef.current) return;

    /*
     * Check delivery before starting the guest OTP flow: sending a code for an
     * order that cannot be delivered anyway is a dead end for the customer.
     * `placeOrder` repeats the check after verification as the final guard.
     */
    if (!isSalon && mode === "delivery") {
      if (!fullDeliveryAddress.trim()) {
        return toast.error("Delivery address is required");
      }

      if (deliveryLocationRequired && !deliveryCoords) {
        return toast.error(
          "Pin your delivery location so we can calculate the distance and fee.",
        );
      }

      if (!deliveryEvaluation.eligible) {
        return toast.error(
          deliveryEvaluation.reason ||
            "Delivery is not available for this address",
        );
      }
    }

    const requestedMethod = cod.enabled
      ? method || paymentMethodRef.current || form.paymentMethod || "whatsapp"
      : "whatsapp";

    paymentMethodRef.current = requestedMethod;

    if (requestedMethod !== form.paymentMethod) {
      setForm((prev) => ({ ...prev, paymentMethod: requestedMethod }));
    }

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
      address: fullDeliveryAddress,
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

    if (!isSalon && mode === "delivery" && !fullDeliveryAddress.trim()) {
      return toast.error("Delivery address is required");
    }

    if (
      !isSalon &&
      mode === "delivery" &&
      deliveryLocationRequired &&
      !deliveryCoords
    ) {
      return toast.error(
        "Pin your delivery location so we can calculate the distance and fee.",
      );
    }

    /*
     * Delivery radius / PIN-code check. The server re-evaluates the same
     * rules, so this guard is just the friendly first line of defence.
     */
    if (!isSalon && mode === "delivery" && !deliveryEvaluation.eligible) {
      return toast.error(
        deliveryEvaluation.reason ||
          "Delivery is not available for this address",
      );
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

    if (form.scheduledAt && !form.scheduledAt.includes("T")) {
      return toast.error("Please select a time for your scheduled order");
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

          /*
           * Customer pinpoint captured by "Use current location". The server
           * recomputes the distance and fee against the store's own saved
           * coordinates, so this is only a hint about where the customer is.
           */
          ...(!isSalon && mode === "delivery"
            ? {
                deliveryLocation: deliveryCoords,
                deliveryPincode,
              }
            : {}),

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

          /* Only sent for product orders when the preference is switched on. */
          staffId: showStaffPreference ? form.staffId || undefined : undefined,

          /*
           * Only meaningful when the business offers COD; otherwise the
           * default is sent and the server stores it. The server re-checks
           * against the tenant's settings so a hand-rolled request cannot
           * pick an option the business never enabled.
           */
          paymentMethod: cod.enabled
            ? paymentMethodRef.current || form.paymentMethod
            : "whatsapp",

          cakeMessage: isSalon
            ? null
            : items.find((i) => i.cakeMessage)?.cakeMessage || null,

          items: items.map((i) => ({
            productId: i.productId,
            name: i.name,
            qty: i.qty,
            unitPrice: i.unitPrice,
            variantKey: i.variantKey,
            variantOptionIds: i.variantOptionIds,
            addonIds: i.addonIds,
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

      /*
       * A failed route (or a proxy in front of it) can answer with an empty
       * body. Calling res.json() on that throws a SyntaxError before the
       * friendly error handling below ever runs, so parse defensively.
       */
      const rawBody = await res.text();

      let data = {};

      if (rawBody) {
        try {
          data = JSON.parse(rawBody);
        } catch {
          data = {};
        }
      }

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

        throw new Error(
          data.error ||
            (res.status >= 500
              ? "The server could not create the order. Please try again."
              : "Failed to create order"),
        );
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

        total: data.order?.total ?? data.total ?? total,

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

        staffName: showStaffPreference
          ? staffList.find((member) => member.id === form.staffId)?.name || null
          : null,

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

      checkoutClearedRef.current = true;
      clearCartCheckout(slug);

      toast.success(
        isSalon
          ? "Appointment created successfully!"
          : "Order created successfully!",
      );

      /*
       * Auto-opening WhatsApp is a business opt-in and is independent of the
       * payment step. A store can enable both: the chat opens in a new tab
       * while the UPI sheet (or gateway checkout) stays on this one.
       */
      if (whatsappSettings.afterOrder.redirectToWhatsApp && data.whatsappUrl) {
        openExternalUrl(data.whatsappUrl);
      }

      /*
       * When the business collects money at checkout, take the customer to the
       * order's own checkout URL straight after the order exists. If the
       * customer abandons or the payment is not confirmed, the order stays
       * "Pending payment" with a Pay Now button on the account screen - it is
       * never silently marked as paid.
       */
      let redirectedToCheckout = false;

      if (data.onlinePayment && createdOrder.id) {
        /* Store UPI wins over the gateway. */
        if (data.upiPayment?.link) {
          redirectedToCheckout = true;
          router.push(
            getTenantUrl(slug, `/account/order/${createdOrder.id}/checkout`),
          );
        } else {
          try {
            const returnUrl = `${window.location.origin}/t/${slug}/account/order/${createdOrder.id}?payment=returned`;

            const paymentResult = await payForOrder({
              slug,
              orderId: createdOrder.id,
              returnUrl,
            });

            if (!paymentResult.paid && paymentResult.error) {
              toast.error(paymentResult.error);
            }
          } catch (paymentError) {
            console.error(paymentError);
            toast.error(
              paymentError.message ||
                "Payment could not be opened. Please use Pay Now.",
            );
          }
        }
      }

      if (!redirectedToCheckout) {
        router.push(getTenantUrl(slug, "/account?tab=orders"));
      }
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

  /*
   * Phone verification happens from the order button, and delivery addresses
   * live in the fulfillment card. Keep this card only for order-specific
   * details that still need to be collected here.
   */
  const showDetailsCard =
    nameAsked ||
    canSchedule ||
    (!isSalon && mode === "dine-in") ||
    (showStaffPreference && staffList.length > 0);

  /*
   * Selecting delivery opens the delivery details sheet once for a signed-in
   * shopper with addresses on file. Saving a new address must not reopen it.
   */
  useEffect(() => {
    if (mode !== "delivery") {
      deliveryDetailsAutoOpenedRef.current = false;
      return;
    }

    if (
      isLinked &&
      savedAddresses.length > 0 &&
      !deliveryDetailsAutoOpenedRef.current
    ) {
      deliveryDetailsAutoOpenedRef.current = true;
      setDeliveryDetailsOpen(true);
    }
  }, [mode, isLinked, savedAddresses.length]);

  const selectSavedAddress = (address) => {
    const hasPinnedCoordinates =
      Number.isFinite(Number(address.latitude)) &&
      Number.isFinite(Number(address.longitude)) &&
      address.latitude !== null &&
      address.latitude !== undefined &&
      address.longitude !== null &&
      address.longitude !== undefined;

    setForm((prev) => ({
      ...prev,
      address: address.line,
      addressDetails: "",
      pincode: extractPincode(address.line) || "",
      googleMapsUrl: hasPinnedCoordinates
        ? `https://www.google.com/maps?q=${address.latitude},${address.longitude}`
        : "",
      latitude: hasPinnedCoordinates ? Number(address.latitude) : null,
      longitude: hasPinnedCoordinates ? Number(address.longitude) : null,
    }));
    setUseNewAddress(false);
  };

  const enterNewAddress = () => {
    setUseNewAddress(true);
    setLocationPickerOpen(true);
  };

  const handleDeliveryDetailsDone = async () => {
    if (!fullDeliveryAddress.trim()) {
      toast.error("Add a delivery address or choose a saved address");
      return;
    }

    if (needsPinnedDeliveryLocation && !deliveryCoords) {
      setLocationPickerOpen(true);
      return;
    }

    if (isLinked && shouldSaveDeliveryAddress) {
      const saved = await saveAddressToProfile();

      if (!saved) return;
    }

    setDeliveryDetailsOpen(false);
  };

  const selectedPaymentMethod = cod.enabled ? form.paymentMethod : "whatsapp";
  const primaryMethod =
    selectedPaymentMethod === "cod"
      ? "cod"
      : online.enabled
        ? "whatsapp"
        : selectedPaymentMethod;
  const primaryLabel =
    online.enabled && primaryMethod !== "cod" ? "Pay Now" : "Order Now";

  return (
    <div
      className="min-h-screen pb-28 lg:pb-10"
      style={{
        background: tenant?.bgTint || "#f8fafc",
      }}
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Checkout header and progress */}
        <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <Link
              href={slug ? getTenantUrl(slug, "/") : "/"}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {isSalon ? "Back to salon" : "Continue shopping"}
            </Link>

            <h3 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900 sm:text-xl">
              {isSalon ? "Book your appointment" : "Checkout & delivery"}
            </h3>
          </div>

          <nav
            aria-label="Checkout progress"
            className="hidden items-center gap-4 text-xs font-semibold md:flex"
          >
            <span className="flex items-center gap-2 text-slate-400">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[10px] text-slate-500">
                ✓
              </span>
              Cart
            </span>
            <span className="text-slate-300">/</span>
            <span className="flex items-center gap-2 text-slate-900">
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
                style={brandSolidStyle}
              >
                2
              </span>
              Checkout &amp; Delivery
            </span>
            <span className="text-slate-300">/</span>
            <span className="flex items-center gap-2 text-slate-400">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[10px] text-slate-400">
                3
              </span>
              Confirmation
            </span>
          </nav>
        </div>

        {items.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <ShoppingBag className="mx-auto h-12 w-12 text-slate-300" />

            <p className="mt-4 text-slate-500">
              {isSalon ? "No services selected" : "Your cart is empty"}
            </p>

            <Link href={slug ? getTenantUrl(slug, "/") : "/"}>
              <Button
                className="mt-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-900 hover:bg-slate-100"
                disabled={!tenant}
              >
                {isSalon ? "Browse services" : "Browse menu"}
              </Button>
            </Link>
          </section>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-8">
              {/* Order review */}
              <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    Order Review
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={brandSoftStyle}
                    >
                      {items.reduce((sum, i) => sum + Number(i.qty || 0), 0)}{" "}
                      item
                      {items.reduce((sum, i) => sum + Number(i.qty || 0), 0) ===
                      1
                        ? ""
                        : "s"}
                    </span>
                  </h2>
                  <Link
                    href={slug ? getTenantUrl(slug, "/") : "/"}
                    className="text-xs font-semibold hover:underline"
                    style={{ color: brandColor }}
                  >
                    Edit cart
                  </Link>
                </div>

                <div className="divide-y divide-slate-100">
                  {items.map((i) => {
                    const productId = i.productId || i.id;
                    const catIcon = i.catIcon || "🍽️";

                    return (
                      <motion.div
                        key={i.lineId}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-center gap-2 py-1.5"
                      >
                        {/* Left: delete button */}
                        <button
                          type="button"
                          aria-label="Remove item"
                          onClick={() => removeItem(i.lineId)}
                          className="flex-shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Center: image + name, click to open product details */}
                        <button
                          type="button"
                          onClick={() => openProduct({ productId, catIcon })}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left transition hover:opacity-90"
                          aria-label={`View ${i.name}`}
                        >
                          <div className="relative h-12 w-12 shrink-0 rounded-md border border-slate-200 bg-slate-100 p-1">
                            {!i.image || imageError ? (
                              <div className="flex h-full w-full items-center justify-center text-xl">
                                {i.catIcon || "🍽️"}
                              </div>
                            ) : (
                              <img
                                src={i.image}
                                alt={i.name}
                                className="h-full w-full rounded-md object-contain"
                                onError={() => setImageError(true)}
                              />
                            )}
                            {productLabel.enabled &&
                              i.diet &&
                              i.diet !== "all" &&
                              (productLabel.kind === "gender" ? (
                                <div className="absolute left-1 top-1 rounded bg-white/90 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-700 shadow-sm">
                                  {productLabelValueText(tenant, i.diet)}
                                </div>
                              ) : (
                                <div className="absolute left-1 top-1 inline-flex items-center rounded bg-white/90 p-[0.15rem] font-semibold text-slate-900 shadow-sm">
                                  <DietSymbol
                                    diet={normalizeProductValue(i.diet, "diet")}
                                    title={productLabelValueText(tenant, i.diet)}
                                  />
                                </div>
                              ))}
                          </div>

                          <div className="min-w-0 flex-1">
                            <h3 className="text-xs leading-tight font-semibold text-slate-900">
                              {i.name}
                            </h3>
                            <div className="mt-0 text-[10px] text-slate-400">
                              {inr(i.unitPrice)} each
                            </div>
                            {(i.variantLabel || i.addons?.length > 0) && (
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {i.variantLabel && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                    {i.variantLabel}
                                  </span>
                                )}
                                {i.addons?.length > 0 && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                    + {i.addons.map((a) => a.name).join(", ")}
                                  </span>
                                )}
                              </div>
                            )}
                            {i.cakeMessage && !isSalon && (
                              <p className="mt-0.5 text-[10px] italic text-slate-500">
                                “{i.cakeMessage}”
                              </p>
                            )}
                          </div>
                        </button>

                        {/* Right: quantity controls */}
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <div className="text-xs font-bold text-slate-900">
                            {inr(Number(i.unitPrice || 0) * Number(i.qty || 0))}
                          </div>
                          <div className="flex items-center gap-1">
                            <div className="flex items-center rounded-md border border-slate-200 bg-slate-50">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQty(i.lineId, i.qty - 1)}
                                className="flex h-6 w-6 items-center justify-center text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center text-[11px] font-bold text-slate-900">
                                {i.qty}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateQty(i.lineId, i.qty + 1)}
                                className="flex h-6 w-6 items-center justify-center text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </article>

              {/* Tenant-dependent details */}
              {!tenant ? (
                <section className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
                      <Loader2 className="h-5 w-5 animate-spin text-slate-600" />
                    </div>

                    <div className="mt-4 text-base font-bold text-slate-900">
                      Getting things ready…
                    </div>

                    <div className="mt-1 text-sm text-slate-500">
                      Loved by you, gathered by us.
                    </div>
                  </div>
                </section>
              ) : (
                <>
                  {/* Fulfillment */}
                  <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                    <div className="mb-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <h2 className="text-sm font-bold text-slate-900">
                        Choose mode from availability
                      </h2>
                    </div>

                    <div
                      className="flex gap-1.5 sm:gap-2"
                      role="radiogroup"
                      aria-label="Fulfillment type"
                    >
                      {orderConfig.modes.map((m) => {
                        const active = mode === m;

                        return (
                          <label
                            key={m}
                            className={`flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg border-2 px-2 py-2 transition sm:justify-start sm:rounded-xl sm:p-3 ${
                              active
                                ? "shadow-sm"
                                : "border-slate-200 hover:border-slate-300"
                            }`}
                            style={active ? brandSoftStyle : undefined}
                          >
                            <input
                              type="radio"
                              name="fulfillment"
                              checked={active}
                              onChange={() => setMode(m)}
                              className="sr-only shrink-0 sm:not-sr-only sm:h-4 sm:w-4"
                              style={{ accentColor: brandColor }}
                            />

                            <span className="ml-0 flex min-w-0 flex-col sm:ml-3">
                              <span className="flex items-center whitespace-nowrap text-[13px] font-bold text-slate-900 sm:text-sm">
                                <span className="mr-1 text-sm sm:mr-2 sm:text-base">
                                  {orderConfig.icons[m]}
                                </span>
                                {orderConfig.labels[m]}
                              </span>

                              <span className="mt-0.5 hidden truncate text-[11px] text-slate-500 sm:block">
                                {isSalon
                                  ? "Choose a time"
                                  : m === "delivery"
                                    ? "To your address"
                                    : m === "pickup"
                                      ? "Collect in store"
                                      : "At the restaurant"}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {!isSalon && mode === "dine-in" && (
                      <div className="mt-4 sm:col-span-2">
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

                    {/* Keep the cart compact; edit address details in a modal. */}
                    {!isSalon && mode === "delivery" && (
                      <>
                        <div
                          id="delivery-address"
                          className="mt-4 border-t border-slate-100 pt-4"
                        >
                          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-slate-500">
                                Delivery address
                              </p>
                              <p className="mt-1 max-h-10 overflow-hidden break-words text-sm font-semibold text-slate-900">
                                {displayDeliveryAddress ||
                                  "Add a delivery address"}
                              </p>
                            </div>
                            <Button
                              type="button"
                              onClick={() => setDeliveryDetailsOpen(true)}
                              className="shrink-0 rounded-lg text-xs font-semibold"
                              style={brandSolidStyle}
                            >
                              {fullDeliveryAddress ? "Edit details" : "Add"}
                            </Button>
                          </div>
                        </div>

                        {deliveryDetailsOpen && (
                          <div
                            className="fixed inset-0 z-[55] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
                            onClick={() => setDeliveryDetailsOpen(false)}
                          >
                            <section
                              role="dialog"
                              aria-modal="true"
                              aria-labelledby="delivery-details-title"
                              onClick={(event) => event.stopPropagation()}
                              className="flex max-h-[calc(100dvh-5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[min(86dvh,720px)] sm:rounded-2xl"
                            >
                              <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
                                <div>
                                  <h2
                                    id="delivery-details-title"
                                    className="text-base font-bold text-slate-900"
                                  >
                                    Delivery details
                                  </h2>
                                  <p className="mt-1 text-xs text-slate-500">
                                    Address, location checks and delivery fees.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  aria-label="Close delivery details"
                                  onClick={() => setDeliveryDetailsOpen(false)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </header>

                              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 [-ms-overflow-style:none] [scrollbar-width:none] sm:p-5 [&::-webkit-scrollbar]:hidden">
                                <div className="space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Button
                                      type="button"
                                      onClick={enterNewAddress}
                                      className="shrink-0 rounded-lg text-xs font-semibold"
                                      style={brandSolidStyle}
                                    >
                                      <Plus className="mr-2 h-4 w-4" />
                                      Add new address
                                    </Button>
                                  </div>

                                  {(useNewAddress ||
                                    !isLinked ||
                                    savedAddresses.length === 0) && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                                      {fullDeliveryAddress.trim() ? (
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="flex min-w-0 items-start gap-2.5">
                                            <MapPin
                                              className="mt-0.5 h-4 w-4 shrink-0"
                                              style={{ color: brandColor }}
                                            />

                                            <div className="min-w-0">
                                              <p className="text-[11px] font-semibold text-slate-400">
                                                Selected address
                                              </p>
                                              <p className="break-words text-sm font-semibold text-slate-900">
                                                {displayDeliveryAddress}
                                              </p>
                                            </div>
                                          </div>

                                          <Button
                                            type="button"
                                            onClick={() =>
                                              setLocationPickerOpen(true)
                                            }
                                            className="shrink-0 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                          >
                                            Edit
                                          </Button>
                                        </div>
                                      ) : (
                                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                          <div>
                                            <p className="text-sm font-semibold text-slate-900">
                                              No address pinned yet
                                            </p>
                                            <p className="mt-0.5 text-[11px] text-slate-500">
                                              Search or tap the map to place the
                                              delivery pin.
                                            </p>
                                          </div>

                                          <Button
                                            type="button"
                                            onClick={enterNewAddress}
                                            className="shrink-0 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                          >
                                            <MapPin className="mr-2 h-4 w-4" />
                                            Pin on map
                                          </Button>
                                        </div>
                                      )}

                                      <div className="mt-3">
                                        <Label htmlFor="delivery-address-details">
                                          Address details
                                        </Label>

                                        <Input
                                          id="delivery-address-details"
                                          value={form.addressDetails}
                                          onChange={(e) =>
                                            setForm((prev) => ({
                                              ...prev,
                                              addressDetails: e.target.value,
                                            }))
                                          }
                                          placeholder="Flat / unit, building, floor, landmark"
                                          className="mt-1.5"
                                        />

                                        <p className="mt-1 text-[11px] text-slate-500">
                                          Added before the pinned address on
                                          your order.
                                        </p>
                                      </div>

                                      {!form.address.trim() && (
                                        <div className="mt-3">
                                          <Label htmlFor="delivery-address-input">
                                            Address line
                                          </Label>

                                          <Textarea
                                            id="delivery-address-input"
                                            value={form.address}
                                            onChange={(e) =>
                                              setForm((prev) => ({
                                                ...prev,
                                                address: e.target.value,
                                              }))
                                            }
                                            rows={2}
                                            className="mt-1.5"
                                            placeholder="Street, area, city and PIN code"
                                          />
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {isLinked && savedAddresses.length > 0 && (
                                    <div className="space-y-2">
                                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                        Saved addresses
                                      </p>

                                      {savedAddresses.map((address) => {
                                        const active =
                                          address.line.trim() ===
                                          fullDeliveryAddress.trim();

                                        return (
                                          <button
                                            key={address.id}
                                            type="button"
                                            onClick={() =>
                                              selectSavedAddress(address)
                                            }
                                            className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                                              active
                                                ? ""
                                                : "border-slate-200 hover:bg-slate-50"
                                            }`}
                                            style={
                                              active
                                                ? brandSoftStyle
                                                : undefined
                                            }
                                          >
                                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                                              <MapPin
                                                className="h-4 w-4"
                                                style={{ color: brandColor }}
                                              />
                                            </span>

                                            <span className="min-w-0 flex-1">
                                              {address.label ? (
                                                <span className="block text-xs font-bold text-slate-900">
                                                  {address.label}
                                                </span>
                                              ) : null}
                                              <span className="block break-words text-sm text-slate-600">
                                                {address.line}
                                              </span>
                                              {Number.isFinite(
                                                Number(address.latitude),
                                              ) &&
                                                Number.isFinite(
                                                  Number(address.longitude),
                                                ) && (
                                                  <span className="mt-0.5 block text-[10px] text-slate-400">
                                                    Location pinned
                                                  </span>
                                                )}
                                            </span>

                                            {active ? (
                                              <Check
                                                className="mt-1 h-4 w-4 shrink-0"
                                                style={{ color: brandColor }}
                                              />
                                            ) : null}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {deliveryVerificationMode === "pincode" && (
                                    <div>
                                      <Label>Delivery PIN code*</Label>

                                      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                                        <Input
                                          value={form.pincode}
                                          inputMode="numeric"
                                          autoComplete="postal-code"
                                          maxLength={6}
                                          placeholder="6-digit PIN code"
                                          className="sm:max-w-[220px]"
                                          onChange={(e) =>
                                            setForm((prev) => ({
                                              ...prev,
                                              pincode: e.target.value
                                                .replace(/\D/g, "")
                                                .slice(0, 6),
                                            }))
                                          }
                                        />

                                        {form.pincode.length === 6 &&
                                        deliveryEvaluation.pin ? (
                                          deliveryEvaluation.pinAllowed ===
                                          false ? (
                                            <span
                                              className={`text-xs font-semibold ${
                                                deliveryEvaluation.action ===
                                                "warn"
                                                  ? "text-amber-700"
                                                  : "text-rose-600"
                                              }`}
                                            >
                                              {deliveryEvaluation.action ===
                                              "warn"
                                                ? "Outside our usual area - order may be confirmed"
                                                : "Not serviceable"}
                                            </span>
                                          ) : (
                                            <span className="text-xs font-semibold text-emerald-600">
                                              Delivery available
                                            </span>
                                          )
                                        ) : form.pincode.length === 6 ? (
                                          <span className="text-xs font-semibold text-rose-600">
                                            Enter a valid PIN code
                                          </span>
                                        ) : (
                                          <span className="text-xs text-slate-500">
                                            Required for delivery
                                          </span>
                                        )}
                                      </div>

                                      <p className="mt-1 text-[11px] text-slate-500">
                                        We check delivery availability for this
                                        PIN code before placing the order.
                                      </p>
                                    </div>
                                  )}

                                  {isLinked &&
                                    needsPinnedDeliveryLocation &&
                                    !deliveryCoords && (
                                      <p className="text-[11px] text-slate-500">
                                        Pin the address to save its exact
                                        delivery location for next time.
                                      </p>
                                    )}

                                  {/* Delivery area, distance and fee feedback */}
                                  <div className="space-y-2">
                                    {deliverySettings.note && (
                                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                                        {deliverySettings.note}
                                      </p>
                                    )}

                                    {deliveryVerificationMode === "geo" &&
                                      (deliverySettings.freeRadiusKm > 0 ||
                                        deliverySettings.radiusKm > 0 ||
                                        deliverySettings.perKmFee > 0) && (
                                        <div className="flex flex-wrap gap-2 text-[11px]">
                                          {deliverySettings.freeRadiusKm >
                                            0 && (
                                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                                              Free delivery within{" "}
                                              {deliverySettings.freeRadiusKm} km
                                            </span>
                                          )}

                                          {deliverySettings.radiusKm > 0 && (
                                            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                                              Delivers within{" "}
                                              {deliverySettings.radiusKm} km
                                            </span>
                                          )}

                                          {deliverySettings.perKmFee > 0 && (
                                            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                                              {inr(deliverySettings.perKmFee)}
                                              /km beyond free radius
                                            </span>
                                          )}
                                        </div>
                                      )}

                                    {deliveryEvaluation.distanceKm !== null && (
                                      <p className="text-[11px] text-slate-500">
                                        📍 {deliveryEvaluation.distanceKm} km
                                        from the store
                                        {deliveryEvaluation.withinRadius ===
                                        true
                                          ? " · in range"
                                          : ""}
                                        {deliveryEvaluation.withinRadius ===
                                        false
                                          ? " · out of range"
                                          : ""}
                                        {deliveryEvaluation.free
                                          ? " · delivery free"
                                          : ""}
                                      </p>
                                    )}

                                    {deliveryEvaluation.action === "warn" && (
                                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                        {deliveryEvaluation.reason} You can
                                        still place the order, but the store may
                                        confirm delivery.
                                      </p>
                                    )}

                                    {deliveryEvaluation.action === "block" && (
                                      <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                                        {deliveryEvaluation.reason} Please
                                        change the address or choose pickup.
                                      </p>
                                    )}

                                    {deliveryEvaluation.action === "verify" && (
                                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                        {deliveryEvaluation.reason}
                                      </p>
                                    )}

                                    {deliveryEvaluation.action === "pickup" && (
                                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                        {deliveryEvaluation.reason}
                                      </p>
                                    )}

                                    {deliveryLocationRequired &&
                                      !deliveryCoords &&
                                      deliveryVerificationMode !== "geo" && (
                                        <p className="text-[11px] text-slate-500">
                                          Pin this address on the map to
                                          calculate its distance and delivery
                                          fee.
                                        </p>
                                      )}

                                    {deliveryVerificationMode === "geo" &&
                                      deliveryEvaluation.action !== "verify" &&
                                      deliveryEvaluation.requiresLocation &&
                                      (deliverySettings.radiusKm > 0 ||
                                        deliverySettings.perKmFee > 0) && (
                                        <p className="text-[11px] text-slate-500">
                                          Pin the saved address on the map or
                                          use your current location to check
                                          delivery availability and the distance
                                          fee.
                                        </p>
                                      )}
                                  </div>
                                </div>
                              </div>

                              <div className="sticky bottom-0 z-10 flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-white p-4 sm:p-5">
                                <p className="hidden text-[11px] text-slate-500 sm:block">
                                  Your address and pin are saved with this
                                  order.
                                </p>

                                <div className="flex w-full gap-2 sm:w-auto">
                                  <Button
                                    type="button"
                                    onClick={() =>
                                      setDeliveryDetailsOpen(false)
                                    }
                                    className="flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
                                  >
                                    Cancel
                                  </Button>

                                  <Button
                                    type="button"
                                    onClick={handleDeliveryDetailsDone}
                                    disabled={savingAddress}
                                    className="flex-1 rounded-lg text-xs font-semibold sm:flex-none"
                                    style={brandSolidStyle}
                                  >
                                    {savingAddress && (
                                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    )}
                                    {isLinked && shouldSaveDeliveryAddress
                                      ? "Save & use"
                                      : "Done"}
                                  </Button>
                                </div>
                              </div>
                            </section>
                          </div>
                        )}
                      </>
                    )}
                  </article>

                  {/* Order-specific details */}
                  {showDetailsCard && (
                    <article
                      id="order-details"
                      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
                    >
                      <div className="border-b border-slate-100 pb-2.5">
                        <h2 className="text-sm font-bold text-slate-900">
                          {isSalon
                            ? "Appointment details"
                            : nameAsked
                              ? "Your details"
                              : "Order details"}
                        </h2>
                      </div>

                      <div className="grid gap-4 pt-4 sm:grid-cols-2">
                        {nameAsked && (
                          <div className="sm:col-span-2">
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

                        {canSchedule && (
                          <>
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
                            {!isSalon && (
                              <p className="sm:col-span-2 -mt-2 text-xs text-slate-500">
                                Optional: choose a requested order time, or
                                leave blank for the earliest available.
                              </p>
                            )}
                          </>
                        )}

                        {showStaffPreference && staffList.length > 0 && (
                          <div className="sm:col-span-2">
                            <Label>Prefer a team member? (optional)</Label>

                            <div className="mt-2 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({ ...prev, staffId: "" }))
                                }
                                className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                                  form.staffId === ""
                                    ? "border-neutral-900 bg-neutral-900 text-white"
                                    : "border-neutral-200 bg-white text-neutral-600"
                                }`}
                              >
                                Any
                              </button>

                              {staffList.map((member) => (
                                <button
                                  key={member.id}
                                  type="button"
                                  onClick={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      staffId: member.id,
                                    }))
                                  }
                                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                                    form.staffId === member.id
                                      ? "border-neutral-900 bg-neutral-900 text-white"
                                      : "border-neutral-200 bg-white text-neutral-600"
                                  }`}
                                >
                                  {member.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </article>
                  )}

                  {/* Special instructions */}
                  <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">
                        {isSalon ? "Additional notes" : "Special Instructions"}
                      </h2>
                      <span className="text-xs text-slate-400">Optional</span>
                    </div>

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
                          : "Write any landmark, directions or customization note here..."
                      }
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[
                        "Avoid ringing bell",
                        "Leave at door",
                        "Call before arrival",
                      ].map((chip) => {
                        const active = form.notes
                          .toLowerCase()
                          .includes(chip.toLowerCase());

                        return (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => toggleInstruction(chip)}
                            className={`rounded-full flex items-center px-3 py-1 text-xs font-medium transition ${
                              active
                                ? "text-slate-900"
                                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                            }`}
                            style={active ? brandSoftStyle : undefined}
                          >
                            🔔 {chip}
                            {active && (
                              <span
                                role="button"
                                tabIndex={0}
                                aria-label={`Remove ${chip}`}
                                className="ml-2 -mr-1 grid h-4 w-4 cursor-pointer place-items-center rounded-full bg-rose-500/10 text-[10px] font-bold text-rose-500 hover:bg-rose-500/20"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  toggleInstruction(chip);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    toggleInstruction(chip);
                                  }
                                }}
                              >
                                ×
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </article>
                </>
              )}
            </section>

            {/* Sticky summary */}
            <aside className="space-y-4 lg:sticky lg:top-6 lg:col-span-4">
              <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                <h2 className="border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">
                  {isSalon ? "Appointment summary" : "Order Summary"}
                </h2>

                <div className="space-y-2 border-b border-slate-100 py-3 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>{isSalon ? "Services" : "Item Subtotal"}</span>
                    <span className="font-medium text-slate-900">
                      {inr(subtotal)}
                    </span>
                  </div>

                  {!isSalon && (
                    <div className="flex justify-between text-slate-600">
                      <span>
                        {orderConfig.labels[mode] || "Pickup"}
                        {mode === "delivery" && (
                          <span className="ml-1 text-[11px] text-slate-400">
                            {needsPinnedDeliveryLocation && !deliveryCoords
                              ? "(Pin location)"
                              : deliveryEvaluation.distanceKm !== null &&
                                  deliverySettings.perKmFee > 0
                                ? `(${deliveryEvaluation.distanceKm} km)`
                                : "(Standard)"}
                          </span>
                        )}
                      </span>
                      <span className="font-medium text-slate-900">
                        {mode === "delivery" &&
                        needsPinnedDeliveryLocation &&
                        !deliveryCoords ? (
                          <span className="text-slate-400">Set location</span>
                        ) : mode === "delivery" &&
                          deliveryFee === 0 &&
                          deliveryEvaluation.free ? (
                          <span className="text-emerald-600">Free</span>
                        ) : (
                          inr(deliveryFee)
                        )}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-600">
                    <span>GST &amp; taxes</span>
                    <span className="font-small text-emerald-600">
                      Included
                    </span>
                  </div>

                  {useMembership && membershipDiscount > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-700">
                      <span>Membership discount</span>
                      <span>−{inr(membershipDiscount)}</span>
                    </div>
                  )}
                </div>

                {/* Payment method */}
                <div className="border-b border-slate-100 py-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Payment Method
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-600">
                      100% Secure
                    </span>
                  </div>

                  <div className="space-y-2" role="radiogroup">
                    {online.enabled && (
                      <label
                        className={`flex items-center justify-between rounded-xl border-2 p-2.5 transition ${
                          selectedPaymentMethod !== "cod"
                            ? "shadow-sm"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                        style={
                          selectedPaymentMethod !== "cod"
                            ? brandSoftStyle
                            : undefined
                        }
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="payment_method"
                            checked={selectedPaymentMethod !== "cod"}
                            onChange={() => selectPaymentMethod("whatsapp")}
                            className="h-4 w-4"
                            style={{ accentColor: brandColor }}
                          />

                          <span>
                            <span className="block text-xs font-bold leading-tight text-slate-900">
                              {storeUpiReady
                                ? "Instant UPI (GPay/PhonePe)"
                                : "Secure online payment"}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              {storeUpiReady
                                ? `${upi.id} • Verified ✓`
                                : "Opens after Order Now"}
                            </span>
                          </span>
                        </span>

                        {storeUpiReady && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                            FASTEST
                          </span>
                        )}
                      </label>
                    )}

                    {cod.enabled && (
                      <label
                        className={`flex items-center justify-between rounded-xl border-2 p-2.5 transition ${
                          selectedPaymentMethod === "cod"
                            ? "shadow-sm"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                        style={
                          selectedPaymentMethod === "cod"
                            ? brandSoftStyle
                            : undefined
                        }
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="payment_method"
                            checked={selectedPaymentMethod === "cod"}
                            onChange={() => selectPaymentMethod("cod")}
                            className="h-4 w-4"
                            style={{ accentColor: brandColor }}
                          />

                          <span>
                            <span className="block text-xs font-bold leading-tight text-slate-900">
                              Cash on Delivery
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              Pay cash/UPI at the doorstep
                            </span>
                          </span>
                        </span>

                        <span className="text-[10px] font-medium text-slate-400">
                          Available
                        </span>
                      </label>
                    )}

                    {!online.enabled && !cod.enabled && (
                      <label className="flex items-center justify-between rounded-xl border-2 p-2.5 shadow-sm">
                        <span className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="payment_method"
                            checked
                            readOnly
                            className="h-4 w-4"
                            style={{ accentColor: brandColor }}
                          />

                          <span>
                            <span className="block text-xs font-bold leading-tight text-slate-900">
                              Confirm on WhatsApp
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              Pay the business directly
                            </span>
                          </span>
                        </span>
                      </label>
                    )}
                  </div>

                  {cod.note && (
                    <p className="mt-2 text-[11px] leading-snug text-slate-500">
                      {cod.note}
                    </p>
                  )}

                  {online.enabled && (
                    <p className="mt-2 text-[11px] leading-snug text-slate-500">
                      {storeUpiReady
                        ? "UPI opens automatically after Order Now."
                        : "Secure payment opens after Order Now."}
                      Cash on delivery skips it.
                    </p>
                  )}
                </div>

                {/* Membership / wallet (kept inside the summary) */}
                {customerAuth &&
                  myMembership &&
                  Number(myMembership.remaining || 0) > 0 && (
                    <div className="mt-4 rounded-xl border bg-neutral-50 p-3">
                      <label className="flex cursor-pointer items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm text-slate-800">
                          <input
                            type="checkbox"
                            checked={useMembership}
                            onChange={(e) => setUseMembership(e.target.checked)}
                            className="h-4 w-4 accent-[var(--storefront-primary)]"
                          />
                          Use membership discount
                        </span>

                        <span className="text-sm font-bold text-emerald-700">
                          −{inr(membershipDiscount)}
                        </span>
                      </label>

                      <p className="mt-1 text-[10px] leading-snug text-slate-500">
                        👑 {myMembership.planName || "Membership"} ·{" "}
                        {inr(myMembership.remaining)} balance left · up to{" "}
                        {inr(membershipDiscount)} off eligible items.
                      </p>
                    </div>
                  )}

                {customerAuth &&
                  wallet &&
                  (Number(wallet.balance) > 0 || Number(wallet.points) > 0) && (
                    <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      {Number(wallet.points) > 0 && (
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm text-slate-800">
                            <input
                              type="checkbox"
                              checked={usePoints}
                              onChange={(e) => setUsePoints(e.target.checked)}
                              className="h-4 w-4 accent-[var(--storefront-primary)]"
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
                          <span className="flex items-center gap-2 text-sm text-slate-800">
                            <input
                              type="checkbox"
                              checked={useWallet}
                              onChange={(e) => setUseWallet(e.target.checked)}
                              className="h-4 w-4 accent-[var(--storefront-primary)]"
                            />
                            {Number(wallet.couponBonus?.amount || 0) > 0
                              ? `Apply coupon bonus (${inr(wallet.couponBonus.amount)})`
                              : `Use wallet (${inr(wallet.balance)})`}
                          </span>
                          <span className="text-sm font-bold text-green-700">
                            −{inr(walletApplied)}
                          </span>
                        </label>
                      )}

                      {Number(wallet.couponBonus?.amount || 0) > 0 && (
                        <div className="text-[11px] text-slate-500">
                          {useWallet
                            ? "Your welcome bonus is covering this order."
                            : "Untick to keep your welcome bonus for your next order."}
                        </div>
                      )}

                      <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                        <span>To pay</span>
                        <span>{inr(payable)}</span>
                      </div>
                    </div>
                  )}

                {/* Total and actions */}
                <div className="py-2">
                  <div className="flex items-baseline justify-between gap-4">
                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                        Total Payable
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-400">
                        {!tenant
                          ? "Getting things ready…"
                          : isSalon
                            ? "Choose your preferred time"
                            : `Estimated ready in ~${tenant.prepTimeMins || 0} min`}
                      </span>
                    </div>
                    <span className="text-2xl font-extrabold tracking-tight text-slate-900">
                      {inr(payable)}
                    </span>
                  </div>
                </div>

                {belowMin && (
                  <p className="mb-3 text-xs text-rose-600">
                    Minimum order is {inr(tenant.minOrder)}. Add more items.
                  </p>
                )}

                <div className="hidden space-y-2.5 lg:block">
                  <Button
                    disabled={placing || belowMin || !tenant}
                    onClick={() => handlePlaceOrder(primaryMethod)}
                    className="h-12 w-full rounded-xl text-sm font-extrabold shadow-lg transition hover:-translate-y-0.5"
                    style={brandSolidStyle}
                  >
                    {!tenant ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Getting things ready…
                      </>
                    ) : placing ? (
                      <>
                        <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                        {isSalon ? "Booking…" : "Creating order…"}
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="mr-2 h-4 w-4" />
                        {primaryLabel} • {inr(payable)}
                      </>
                    )}
                  </Button>
                </div>

                {whatsappSettings.enquiry.enabled && (
                  <div className="mt-4 hidden lg:block">
                    <Button
                      disabled={placing || !tenant}
                      onClick={sendEnquiry}
                      className="h-11 w-full rounded-xl border border-emerald-600 bg-white font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <MessageCircle className="mr-2 h-4 w-4" />
                      Enquiry on WhatsApp
                    </Button>
                    <p className="mt-2 text-center text-[11px] text-slate-400">
                      Chat with our team for sizing &amp; customizations. No
                      order is created.
                    </p>
                  </div>
                )}

                <p className="mt-3 text-center text-[11px] text-slate-400">
                  {whatsappSettings.afterOrder.redirectToWhatsApp
                    ? isSalon
                      ? "WhatsApp opens after your appointment is created."
                      : "WhatsApp opens after your order is created."
                    : isSalon
                      ? "Your appointment is created instantly."
                      : "Your order is created instantly. You can open WhatsApp from the confirmation."}
                </p>
              </article>

              {/* Trust strip */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div
                  className={`grid gap-2 text-center ${returnSettings.enabled ? "grid-cols-3" : "grid-cols-2"}`}
                >
                  <div className="flex flex-col items-center">
                    <span className="mb-1 text-base">🛡️</span>
                    <span className="text-[11px] font-semibold text-slate-700">
                      Genuine
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Direct from us
                    </span>
                  </div>

                  {returnSettings.enabled && (
                    <div className="flex flex-col items-center">
                      <span className="mb-1 text-base">🔄</span>
                      <span className="text-[11px] font-semibold text-slate-700">
                        Easy returns
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Within {returnSettings.windowDays} days
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col items-center">
                    <span className="mb-1 text-base">🔒</span>
                    <span className="text-[11px] font-semibold text-slate-700">
                      Secure
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Private checkout
                    </span>
                  </div>
                </div>

                {returnSettings.enabled && returnSettings.policy && (
                  <p className="mt-3 whitespace-pre-line border-t border-slate-200 pt-3 text-center text-[11px] leading-relaxed text-slate-500">
                    {returnSettings.policy}
                  </p>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Mobile action bar */}
      {items.length > 0 && tenant && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-500">To pay</div>
              <div className="text-base font-extrabold text-slate-900">
                {inr(payable)}
              </div>
            </div>

            {whatsappSettings.enquiry.enabled && (
              <Button
                aria-label="Enquiry on WhatsApp"
                disabled={placing || !tenant}
                onClick={sendEnquiry}
                className="h-12 shrink-0 rounded-xl border border-emerald-600 bg-white px-3 font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                <MessageCircle className="h-4 w-4" />
              </Button>
            )}

            <Button
              disabled={placing || belowMin}
              onClick={() => handlePlaceOrder(primaryMethod)}
              className="h-12 shrink-0 rounded-xl px-4 text-xs font-extrabold sm:px-6"
              style={brandSolidStyle}
            >
              {placing ? (
                <>
                  <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Placing…
                </>
              ) : (
                <>
                  <ShoppingBag className="mr-2 h-4 w-4" />
                  {primaryLabel}
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {locationPickerOpen && (
        <DeliveryLocationPicker
          initialLocation={deliveryCoords}
          fallbackCenter={getTenantCoordinates(tenant)}
          brandColor={brandColor}
          onClose={() => setLocationPickerOpen(false)}
          onSelect={handleSelectDeliveryLocation}
        />
      )}
    </div>
  );
}

/*
 * Key the cart by store so switching between two storefronts in the same tab
 * remounts it. Without this, a half-filled address or checkout toggle from
 * one store could survive into another store's cart.
 */
export default function CartPage() {
  const { slug } = useParams();

  return <CartPageContent key={slug} />;
}
