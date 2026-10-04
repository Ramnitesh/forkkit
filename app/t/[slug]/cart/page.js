"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  ExternalLink,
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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { getStoredCustomer } from "@/app/t/[slug]/account/page";
import {
  getDayShifts,
  getDayKey,
  WEEK_DAYS,
} from "@/lib/business-hours";

const DAY_LABELS = Object.fromEntries(
  WEEK_DAYS.map(({ key, label }) => [key, label]),
);
import {
  getCurrentLocation,
  getReadableTextColor,
  getReadableColor,
} from "@/lib/utils";
import { DietSymbol } from "@/components/slug/common/diet-symbol";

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
   * True when the picked date is explicitly marked closed — drives the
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
                ? "border-neutral-900 ring-4 ring-neutral-100"
                : "border-neutral-200 bg-white hover:border-neutral-400"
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
                className={`mt-0.5 text-sm font-bold ${
                  date ? "text-neutral-900" : "text-neutral-400"
                }`}
              >
                {formatDate(date)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${
                showCalendar ? "rotate-180" : ""
              }`}
            />
          </button>

          {showCalendar && (
            <div
              className={`absolute left-0 z-50 w-[calc(100vw-32px)] max-w-[360px] rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl ${
                calendarPosition === "above"
                  ? "bottom-full mb-2"
                  : "top-full mt-2"
              }`}
            >
              {/* Calendar header */}
              <div className="mb-4 flex items-center justify-between">
                <button
                  type="button"
                  disabled={!canGoPrevious}
                  onClick={() => changeMonth(-1)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
                    canGoPrevious
                      ? "hover:bg-neutral-100"
                      : "cursor-not-allowed text-neutral-300"
                  }`}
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

                  const isClosedDay =
                    !getDayShifts(businessHours, dateKey).length;

                  const disabled = isPast || isClosedDay;

                  return (
                    <button
                      key={calendarDate.toISOString()}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelectDate(calendarDate)}
                      className={`relative flex aspect-square items-center justify-center rounded-xl text-sm font-semibold transition-all ${
                        selected
                          ? "bg-neutral-900 text-white shadow-md"
                          : isToday
                            ? "bg-neutral-100 text-neutral-900"
                            : disabled
                              ? "cursor-not-allowed text-neutral-300"
                              : "text-neutral-700 hover:bg-neutral-100"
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
                ? "border-neutral-900 ring-4 ring-neutral-100"
                : "border-neutral-200 bg-white hover:border-neutral-400"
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
                className={`mt-0.5 text-sm font-bold ${
                  time ? "text-neutral-900" : "text-neutral-400"
                }`}
              >
                {formatTime(time)}
              </div>
            </div>

            <ChevronDown
              className={`h-4 w-4 text-neutral-400 transition-transform ${
                showTimes ? "rotate-180" : ""
              }`}
            />
          </button>

          {showTimes && (
            <div
              className={`absolute left-0 z-50 w-full overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl ${
                timePosition === "above" ? "bottom-full mb-2" : "top-full mt-2"
              }`}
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
                            ? "bg-neutral-900 text-white shadow-sm"
                            : "text-neutral-700 hover:bg-neutral-100"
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
  });

  const [placing, setPlacing] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(null);

  /*
   * Logged-in customer (if any) — prefills the contact form and links
   * the order to their account for history / wallet / loyalty.
   */
  const [customerAuth, setCustomerAuth] = useState(null);

  /*
   * Wallet + loyalty options at checkout (wallet module plans only).
   */
  const [wallet, setWallet] = useState(null);
  const [useWallet, setUseWallet] = useState(false);
  const [usePoints, setUsePoints] = useState(false);
  const [useMembership, setUseMembership] = useState(false);

  /*
   * Active membership (display estimate only — the server re-computes
   * the scope-aware amount and its eligible items at checkout).
   */
  const [myMembership, setMyMembership] = useState(null);

  const isSalon = tenant?.template === "salon";

  const orderConfig = isSalon
    ? {
        modes: ["appointment"],
        defaultMode: "appointment",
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
        submitLabel: "Book via WhatsApp",
      }
    : {
        modes: ["pickup", "delivery", "dine-in"],
        defaultMode: "pickup",
        labels: {
          pickup: "Pickup",
          delivery: "Delivery",
          "dine-in": "Dine-in",
        },
        icons: {
          pickup: "🏪",
          delivery: "🚚",
          "dine-in": "🍽️",
        },
        showDelivery: true,
        showTable: true,
        showDeliveryFee: true,
        showAddress: true,
        submitLabel: "Place order via WhatsApp",
      };

  const orderStorageKey = slug ? `indocia-order-success-${String(slug)}` : null;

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
   * Prefill the form from the logged-in customer's saved profile.
   */
  useEffect(() => {
    if (!slug) return;

    const stored = getStoredCustomer(slug);

    if (!stored?.customer) return;

    setCustomerAuth(stored);

    setForm((prev) => ({
      ...prev,
      name: prev.name || stored.customer.name || "",
      phone: prev.phone || stored.customer.phone || "",
      address:
        prev.address ||
        (Array.isArray(stored.customer.addresses) && stored.customer.addresses[0]
          ? stored.customer.addresses[0]
          : ""),
    }));

    /*
     * Load wallet/points summary for checkout options.
     */
    fetch("/api/customer/wallet", {
      headers: { Authorization: `Bearer ${stored.token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.wallet) return;

        setWallet(data.wallet);

        /*
         * A referred customer's signup bonus is applied to this order by the
         * server whether or not they tick anything. Pre-ticking the toggle
         * here is not what makes that happen — it only means the reduction
         * shows up in the total they are about to confirm, with a reason,
         * instead of arriving as an unexplained debit later.
         *
         * Unticking it sends referralBonusOptOut, which is the only way to
         * keep the bonus in the wallet for next time.
         */
        if (Number(data.wallet.referralBonus?.amount || 0) > 0) {
          setUseWallet(true);
        }
      })
      .catch(() => {});

    /*
     * Load the active membership for the display-only discount line.
     */
    fetch(`/api/tenant/${encodeURIComponent(slug)}/membership`, {
      headers: { Authorization: `Bearer ${stored.token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.myMembership) setMyMembership(data.myMembership);
      })
      .catch(() => {});
  }, [slug]);

  useEffect(() => {
    if (!orderStorageKey || !tenant) return;

    try {
      const saved = localStorage.getItem(orderStorageKey);

      if (!saved) return;

      const parsed = JSON.parse(saved);

      if (parsed?.order) {
        setOrderSuccess(parsed);

        if (isSalon) {
          setMode("appointment");
        } else if (parsed.mode) {
          setMode(parsed.mode);
        }

        if (parsed.form) {
          setForm(parsed.form);
        }
      }
    } catch (error) {
      console.error("Failed to restore order summary:", error);

      try {
        localStorage.removeItem(orderStorageKey);
      } catch {}
    }
  }, [orderStorageKey, tenant, isSalon]);

  useEffect(() => {
    if (!orderStorageKey || !orderSuccess) return;

    try {
      localStorage.setItem(
        orderStorageKey,
        JSON.stringify({
          ...orderSuccess,
          mode: isSalon ? "appointment" : mode,
          form,
        }),
      );
    } catch (error) {
      console.error("Failed to save order summary:", error);
    }
  }, [orderSuccess, mode, form, orderStorageKey, isSalon]);

  const clearSavedOrderSummary = () => {
    if (orderStorageKey) {
      try {
        localStorage.removeItem(orderStorageKey);
      } catch (error) {
        console.error("Failed to clear order summary:", error);
      }
    }

    setOrderSuccess(null);

    setForm({
      name: "",
      phone: "",
      address: "",
      tableNumber: "",
      notes: "",
      occasion: "",
      scheduledAt: "",
      googleMapsUrl: "",
    });

    setMode(orderConfig.defaultMode);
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

  if (orderSuccess) {
    const order = orderSuccess.order;

    const successMode = isSalon ? "appointment" : orderSuccess.mode || mode;

    const successForm = orderSuccess.form || form;

    const orderItems = order?.items?.length > 0 ? order.items : [];

    const orderSubtotal =
      order?.subtotal ??
      orderItems.reduce(
        (sum, item) =>
          sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
        0,
      );

    const orderDeliveryFee =
      order?.deliveryFee ??
      (!isSalon && successMode === "delivery"
        ? Number(tenant.deliveryFee || 0)
        : 0);

    const orderTotal =
      order?.total ?? orderSubtotal + Number(orderDeliveryFee || 0);

    return (
      <div
        className="min-h-screen"
        style={{
          background: tenant.bgTint || "#fafafa",
        }}
      >
        <div className="container mx-auto max-w-2xl px-4 py-8 sm:py-12">
          <motion.div
            initial={{
              opacity: 0,
              y: 20,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.4,
            }}
          >
            <Card className="overflow-hidden">
              <div
                className="px-6 py-10 text-center text-white sm:px-10"
                style={{
                  background: "linear-gradient(135deg, #0c9a40, #48c268)",
                }}
              >
                <motion.div
                  initial={{
                    scale: 0.5,
                    opacity: 0,
                  }}
                  animate={{
                    scale: 1,
                    opacity: 1,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 200,
                    damping: 15,
                  }}
                  className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white/20 backdrop-blur"
                >
                  <CircleCheckBig className="h-11 w-11 text-white" />
                </motion.div>

                <h1 className="mt-5 text-3xl font-black">
                  {isSalon ? "Appointment Created! 🎉" : "Order Created! 🎉"}
                </h1>

                <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/90">
                  {isSalon
                    ? "Your appointment request has been created successfully. WhatsApp has been opened so you can confirm your appointment directly with the salon."
                    : "Your order has been created successfully. WhatsApp has been opened so you can send your order directly to the store."}
                </p>
              </div>

              <div className="p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold">
                    {isSalon ? "Your appointment" : "Your order"}
                  </h2>

                  <span
                    className="rounded-full px-3 py-1 text-xs font-semibold"
                    style={{
                      background: `${tenant.primaryColor || "#f97316"}15`,
                      color: tenant.primaryColor || "#f97316",
                    }}
                  >
                    {isSalon
                      ? "📅 Appointment"
                      : successMode === "delivery"
                        ? "🚚 Delivery"
                        : successMode === "dine-in"
                          ? "🍽️ Dine-in"
                          : "🏪 Pickup"}
                  </span>
                </div>

                <div className="space-y-4">
                  {orderItems.length > 0 ? (
                    orderItems.map((item, index) => (
                      <div
                        key={`${item.productId || item.name || "item"}-${index}`}
                        className="flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">
                            {item.qty} × {item.name}
                          </div>

                          {item.variantLabel && (
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {item.variantLabel}
                            </div>
                          )}

                          {item.addons?.length > 0 && (
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              + {item.addons.map((a) => a.name).join(", ")}
                            </div>
                          )}

                          {item.cakeMessage && !isSalon && (
                            <div className="mt-0.5 text-xs italic text-muted-foreground">
                              “{item.cakeMessage}”
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 font-semibold">
                          {inr(
                            Number(item.unitPrice || 0) * Number(item.qty || 0),
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl bg-slate-50 p-4 text-center text-sm text-muted-foreground">
                      {isSalon
                        ? "Your appointment services have been successfully added."
                        : "Your order items have been successfully added."}
                    </div>
                  )}
                </div>

                <div className="mt-6 space-y-2 border-t pt-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {isSalon ? "Services" : "Subtotal"}
                    </span>

                    <span>{inr(orderSubtotal)}</span>
                  </div>

                  {!isSalon && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {successMode === "delivery"
                          ? "Delivery"
                          : successMode === "dine-in"
                            ? "Dine-in"
                            : "Pickup"}
                      </span>

                      <span>{inr(orderDeliveryFee)}</span>
                    </div>
                  )}

                  <div className="flex justify-between border-t pt-3 text-base font-black">
                    <span>Total</span>

                    <span>{inr(orderTotal)}</span>
                  </div>
                </div>

                <div className="mt-6 rounded-xl bg-slate-50 p-4">
                  <h3 className="mb-3 text-sm font-bold">
                    {isSalon ? "Appointment details" : "Order details"}
                  </h3>

                  <div className="space-y-2 text-sm">
                    {successForm.name && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">Name</span>

                        <span className="max-w-[65%] text-right font-medium">
                          {successForm.name}
                        </span>
                      </div>
                    )}

                    {successForm.phone && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">Phone</span>

                        <span className="font-medium">{successForm.phone}</span>
                      </div>
                    )}

                    {!isSalon &&
                      successMode === "delivery" &&
                      successForm.address && (
                        <div className="flex justify-between gap-4">
                          <span className="text-muted-foreground">Address</span>

                          <span className="max-w-[65%] text-right font-medium">
                            {successForm.address}
                          </span>
                        </div>
                      )}

                    {!isSalon &&
                      successMode === "dine-in" &&
                      successForm.tableNumber && (
                        <div className="flex justify-between gap-4">
                          <span className="text-muted-foreground">
                            Table number
                          </span>

                          <span className="font-medium">
                            {successForm.tableNumber}
                          </span>
                        </div>
                      )}

                    {successForm.scheduledAt && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">
                          {isSalon ? "Appointment" : "Scheduled"}
                        </span>

                        <span className="max-w-[65%] text-right font-medium">
                          {new Date(successForm.scheduledAt).toLocaleString(
                            "en-IN",
                          )}
                        </span>
                      </div>
                    )}

                    {successForm.notes && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">Notes</span>

                        <span className="max-w-[65%] text-right font-medium">
                          {successForm.notes}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {orderSuccess.whatsappUrl && (
                  <Button
                    onClick={() => {
                      window.open(orderSuccess.whatsappUrl, "_blank");
                    }}
                    className="mt-6 h-12 w-full text-base font-bold"
                    style={{
                      background: "#25D366",
                      color: "white",
                    }}
                  >
                    <MessageCircle className="mr-2 h-5 w-5" />
                    Open WhatsApp Again
                    <ExternalLink className="ml-2 h-4 w-4" />
                  </Button>
                )}

                <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
                  {isSalon
                    ? "Please send the WhatsApp message to confirm your appointment with the salon."
                    : "Please send the WhatsApp message to confirm your order with the store."}
                </p>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    clearSavedOrderSummary();
                    router.back();
                  }}
                  className="mt-4 w-full"
                  style={{
                    borderColor: tenant.primaryColor,
                    color: tenant.primaryColor,
                  }}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  {isSalon ? "Back to salon" : "Continue shopping"}
                </Button>
              </div>
            </Card>

            <div className="mt-6 text-center">
              <p className="text-sm text-muted-foreground">
                Thank you for choosing{" "}
                <span className="font-semibold text-foreground">
                  {tenant.name}
                </span>{" "}
                ❤️
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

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
   * Membership discount (display only — the server re-computes the
   * scope-aware discount and enforces the per-share cap at checkout).
   * Estimate: plan percentage on the subtotal, capped at the member's
   * remaining balance.
   */
  const membershipDiscount =
    customerAuth &&
    myMembership &&
    Number(myMembership.remaining || 0) > 0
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
   * Points + wallet math (display only — the server re-computes and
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

  const placeOrder = async () => {
    if (!tenant) {
      return toast.error("Please wait while the store is loading");
    }

    if (!items.length) {
      return toast.error(isSalon ? "No services selected" : "Cart is empty");
    }

    if (!form.phone) {
      return toast.error("Phone number is required");
    }

    if (!/^\d{10}$/.test(form.phone)) {
      return toast.error("Please enter a valid 10 digit phone number");
    }

    if (!isSalon && mode === "delivery" && !form.address) {
      return toast.error("Delivery address is required");
    }

    if (!isSalon && mode === "dine-in" && !form.tableNumber) {
      return toast.error("Table number is required");
    }

    if (!form.scheduledAt || !form.scheduledAt.includes("T")) {
      return toast.error(
        isSalon
          ? "Appointment date and time is required"
          : "Scheduled date and time is required",
      );
    }

    if (belowMin) {
      return toast.error(`Minimum order is ${inr(tenant.minOrder)}`);
    }

    setPlacing(true);

    try {
      const checkoutMode = isSalon ? "appointment" : mode;

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(customerAuth?.token
            ? { Authorization: `Bearer ${customerAuth.token}` }
            : {}),
        },
        body: JSON.stringify({
          tenantSlug: slug,

          ...(outletId ? { outletId } : {}),

          ...(customerAuth?.token && (useWallet || usePoints)
            ? {
                walletApplied: useWallet ? walletApplied : 0,
                pointsRedeemed: usePoints ? Number(wallet?.points || 0) : 0,
              }
            : {}),

          /*
           * Sent whenever a referral bonus is held, not only when one of the
           * toggles above is on. Unticking the wallet is how a customer keeps
           * their bonus for the next order, and this is the only signal that
           * says so — without it the server applies the bonus they just
           * declined, and the total they confirmed is not the total they
           * were charged.
           */
          ...(customerAuth?.token &&
          Number(wallet?.referralBonus?.amount || 0) > 0
            ? { referralBonusOptOut: !useWallet }
            : {}),

          ...(customerAuth?.token ? { applyMembership: useMembership } : {}),

          customer: {
            name: form.name,
            phone: form.phone,
            address: isSalon ? "" : form.address,
            tableNumber: !isSalon && mode === "dine-in" ? form.tableNumber : "",
            googleMapsUrl: isSalon ? "" : form.googleMapsUrl || "",
          },

          mode: checkoutMode,

          scheduledAt: form.scheduledAt,
          occasion: form.occasion,
          notes: form.notes,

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

      const successData = {
        order: createdOrder,

        orderId: data.order?.id || data.orderId || data.id || null,

        whatsappUrl: data.whatsappUrl || null,

        mode: checkoutMode,

        form: {
          ...form,
        },
      };

      if (orderStorageKey) {
        try {
          localStorage.setItem(orderStorageKey, JSON.stringify(successData));
        } catch (storageError) {
          console.error("Failed to persist order summary:", storageError);
        }
      }

      setOrderSuccess(successData);

      clear();

      toast.success(
        isSalon
          ? "Appointment created successfully!"
          : "Order created successfully!",
      );

      if (data.whatsappUrl) {
        window.open(data.whatsappUrl, "_blank");
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
          (isSalon ? "Failed to create appointment" : "Failed to create order"),
      );
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div
      className="min-h-screen"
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
                className="mt-4"
                disabled={!tenant}
                style={{
                  background: tenant?.primaryColor || "#111827",
                  color: getReadableColor(tenant?.primaryColor),
                }}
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
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100">
                      {!i.image || imageError ? (
                        <div className="flex h-full w-full items-center justify-center text-3xl">
                          {i.catIcon || "🍽️"}
                        </div>
                      ) : (
                        <img
                          src={i.image}
                          alt={i.name}
                          className="h-full w-full object-cover"
                          onError={() => setImageError(true)}
                        />
                      )}

                      {!isSalon && i.diet && i.diet !== "all" && (
                        <div className="absolute left-1 top-1 inline-flex items-center gap-1 rounded-lg bg-white/90 px-[0.15rem] py-[0.15rem] font-semibold text-slate-900 shadow-sm">
                          <DietSymbol diet={i.diet} />
                        </div>
                      )}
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
                        className={`flex-1 rounded-lg border-2 py-3 text-sm font-semibold transition ${
                          mode === m
                            ? "shadow-sm"
                            : "border-neutral-200 bg-white text-neutral-700"
                        }`}
                        style={
                          mode === m
                            ? {
                                background: tenant.primaryColor,
                                borderColor: tenant.primaryColor,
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
                            className={`mt-0.5 block text-[10px] ${
                              mode === m
                                ? getReadableTextColor(tenant.primaryColor)
                                : "text-muted-foreground"
                            }`}
                          >
                            Select your preferred time
                          </span>
                        )}

                        {!isSalon && m === "delivery" && (
                          <span className="mt-0.5 block text-[10px] opacity-80">
                            Contact store
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Name</Label>

                      <Input
                        value={form.name}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            name: e.target.value,
                          }))
                        }
                        placeholder="Your name"
                      />
                    </div>

                    <div>
                      <Label>Phone*</Label>

                      <Input
                        value={form.phone}
                        onChange={(e) => {
                          const value = e.target.value.replace(/\D/g, "");

                          if (value.length <= 10) {
                            setForm((prev) => ({
                              ...prev,
                              phone: value,
                            }));
                          }
                        }}
                        maxLength={10}
                        type="tel"
                        placeholder="Enter phone number"
                      />
                    </div>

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

                    {!isSalon && mode === "dine-in" && (
                      <div>
                        <Label>Table Number*</Label>

                        <Input
                          value={form.tableNumber}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              tableNumber: e.target.value,
                            }))
                          }
                          placeholder="e.g. 5"
                          maxLength={10}
                        />
                      </div>
                    )}

                    {!isSalon && mode === "delivery" && (
                      <div className="sm:col-span-2">
                        <Label>Complete Delivery Address*</Label>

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

                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleGetCurrentLocation}
                            disabled={loadingLocation}
                            className="w-full sm:w-auto"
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
                        </div>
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
                      <span>
                        {mode === "delivery"
                          ? "Delivery"
                          : mode === "dine-in"
                            ? "Dine-in"
                            : "Pickup"}
                      </span>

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

                  {/* MEMBERSHIP (opt-in) — logged-in members with balance left */}
                  {customerAuth && myMembership && Number(myMembership.remaining || 0) > 0 && (
                    <div className="mt-3 rounded-xl border bg-neutral-50 p-3">
                      <label className="flex cursor-pointer items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={useMembership}
                            onChange={(e) => setUseMembership(e.target.checked)}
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
                  {customerAuth && wallet && (Number(wallet.balance) > 0 || Number(wallet.points) > 0) && (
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
                            {Number(wallet.referralBonus?.amount || 0) > 0
                              ? `Apply your referral bonus (${inr(wallet.referralBonus.amount)})`
                              : `Use wallet (${inr(wallet.balance)})`}
                          </span>
                          <span className="text-sm font-bold text-green-700">
                            −{inr(walletApplied)}
                          </span>
                        </label>
                      )}

                      {Number(wallet.referralBonus?.amount || 0) > 0 && (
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

                <Button
                  disabled={placing || belowMin || !tenant}
                  onClick={placeOrder}
                  className="mt-4 h-12 w-full font-semibold"
                  style={{
                    background: tenant?.primaryColor,
                    color: getReadableColor(tenant?.primaryColor),
                  }}
                >
                  {!tenant ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Getting things ready…
                    </>
                  ) : placing ? (
                    <>
                      <span className="mr-2 h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />

                      {isSalon
                        ? "Creating appointment..."
                        : "Creating order..."}
                    </>
                  ) : (
                    <>
                      <MessageCircle className="mr-2 h-5 w-5" />

                      {orderConfig.submitLabel}
                    </>
                  )}
                </Button>

                <p className="mt-2 text-center text-xs text-muted-foreground">
                  {isSalon
                    ? "WhatsApp will open automatically after your appointment request is created."
                    : "WhatsApp will open automatically after your order is created."}
                </p>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
