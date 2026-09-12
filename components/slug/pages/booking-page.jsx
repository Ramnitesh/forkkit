"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  Users,
  CheckCircle2,
  Phone,
  MapPin,
  MessageCircle,
  ExternalLink,
} from "lucide-react";

import { getTenantUrl } from "@/lib/navigation";

/* =========================================================
   TIME HELPERS
========================================================= */

function timeToMinutes(time) {
  if (!time) return 0;

  const [hours, minutes] = time.split(":").map(Number);

  return hours * 60 + minutes;
}

function minutesToTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function formatTime(time) {
  if (!time) return "";

  const [hours, minutes] = time.split(":").map(Number);

  const date = new Date();

  date.setHours(hours, minutes, 0, 0);

  return date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/* =========================================================
   BOOKING CONFIGURATION
========================================================= */

const bookingConfigs = {
  restaurant: {
    headerLabel: "Table Booking",

    title: "Book a Table",

    subtitle: "Reserve your table and enjoy your time with us.",

    successType: "table booking",

    successTitle: "Table Request Received! 🎉",

    successMessage:
      "Your table booking request has been created successfully. WhatsApp has been opened so you can confirm your booking directly with the restaurant.",

    notesLabel: "Special Request",

    notesPlaceholder: "Birthday, anniversary, window seat...",

    submitLabel: "Request Table",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your table booking with the restaurant.",

    mode: "table-booking",

    bookingType: "table",

    showGuests: true,

    showService: false,

    showAddress: false,
  },

  cafe: {
    headerLabel: "Spot Reservation",

    title: "Reserve a Spot",

    subtitle: "Choose a convenient time and we'll have a spot ready for you.",

    successType: "spot reservation",

    successTitle: "Spot Reserved! 🎉",

    successMessage:
      "Your reservation request has been created successfully. WhatsApp has been opened so you can confirm your reservation directly with the cafe.",

    notesLabel: "Special Request",

    notesPlaceholder: "Window seat, quiet corner, celebration...",

    submitLabel: "Reserve My Spot",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your reservation with the cafe.",

    mode: "spot-reservation",

    bookingType: "spot",

    showGuests: true,

    showService: false,

    showAddress: false,
  },

  bakery: {
    headerLabel: "Spot Reservation",

    title: "Reserve a Spot",

    subtitle: "Choose a convenient time and we'll have a spot ready for you.",

    successType: "spot reservation",

    successTitle: "Spot Reserved! 🎉",

    successMessage:
      "Your reservation request has been created successfully. WhatsApp has been opened so you can confirm your reservation directly with the bakery.",

    notesLabel: "Special Request",

    notesPlaceholder: "Window seat, quiet corner, celebration...",

    submitLabel: "Reserve My Spot",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your reservation with the bakery.",

    mode: "spot-reservation",

    bookingType: "spot",

    showGuests: true,

    showService: false,

    showAddress: false,
  },

  salon: {
    headerLabel: "Appointment",

    title: "Book an Appointment",

    subtitle: "Choose a convenient time and let our team take care of you.",

    successType: "appointment request",

    successTitle: "Appointment Created! 🎉",

    successMessage:
      "Your appointment request has been created successfully. WhatsApp has been opened so you can confirm your appointment directly with the salon.",

    notesLabel: "Additional Notes",

    notesPlaceholder: "Anything we should know?",

    submitLabel: "Request Appointment",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your appointment with the salon.",

    mode: "appointment",

    bookingType: "appointment",

    showGuests: false,

    showService: true,

    showAddress: false,
  },

  spa: {
    headerLabel: "Appointment",

    title: "Book an Appointment",

    subtitle:
      "Choose a convenient time for a relaxing experience with our team.",

    successType: "appointment request",

    successTitle: "Appointment Created! 🎉",

    successMessage:
      "Your appointment request has been created successfully. WhatsApp has been opened so you can confirm your appointment directly with the spa.",

    notesLabel: "Treatment Notes",

    notesPlaceholder: "Anything we should know about your treatment?",

    submitLabel: "Book Appointment",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your appointment with the spa.",

    mode: "appointment",

    bookingType: "appointment",

    showGuests: false,

    showService: true,

    showAddress: false,
  },

  tiffin: {
    headerLabel: "Meal Planning",

    title: "Plan Your Meals",

    subtitle: "Choose when you'd like your meals to start.",

    successType: "meal request",

    successTitle: "Meal Plan Request Received! 🎉",

    successMessage:
      "Your meal planning request has been created successfully. WhatsApp has been opened so you can confirm your meal plan directly with the tiffin service.",

    notesLabel: "Meal Notes",

    notesPlaceholder: "Any dietary or delivery instructions?",

    submitLabel: "Plan My Meals",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your meal plan with the tiffin service.",

    mode: "meal-planning",

    bookingType: "meal",

    showGuests: false,

    showService: false,

    showAddress: true,
  },

  cloud_kitchen: {
    headerLabel: "Order Scheduling",

    title: "Schedule Your Order",

    subtitle: "Choose a convenient time for your order.",

    successType: "scheduled order",

    successTitle: "Order Scheduled! 🎉",

    successMessage:
      "Your scheduled order request has been created successfully. WhatsApp has been opened so you can confirm your order directly with the kitchen.",

    notesLabel: "Order Notes",

    notesPlaceholder: "Any special instructions?",

    submitLabel: "Schedule Order",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your scheduled order with the kitchen.",

    mode: "scheduled-order",

    bookingType: "scheduled_order",

    showGuests: false,

    showService: false,

    showAddress: true,
  },

  default: {
    headerLabel: "Booking",

    title: "Make a Booking",

    subtitle: "Choose a convenient date and time.",

    successType: "booking request",

    successTitle: "Request Received! 🎉",

    successMessage:
      "Your request has been created successfully. WhatsApp has been opened so you can confirm it directly with the business.",

    notesLabel: "Additional Notes",

    notesPlaceholder: "Anything we should know?",

    submitLabel: "Submit Request",

    whatsappMessage:
      "Please send the WhatsApp message to confirm your request.",

    mode: "booking",

    bookingType: "table",

    showGuests: false,

    showService: false,

    showAddress: false,
  },
};

/* =========================================================
   COMPONENT
========================================================= */

export default function BookingPage({
  data,
  slug,
  businessType = "restaurant",
}) {
  const t = data?.tenant || {};

  const searchParams = useSearchParams();

  const router = useRouter();

  /* =======================================================
     TEMPLATE
  ======================================================= */

  const template = String(
    t?.template || businessType || "restaurant",
  ).toLowerCase();

  const bookingConfig = bookingConfigs[template] || bookingConfigs.default;

  const {
    headerLabel,
    title,
    subtitle,
    successType,
    successTitle,
    successMessage,
    notesLabel,
    notesPlaceholder,
    submitLabel,
    whatsappMessage,
    bookingType,
    showGuests,
    showService,
    showAddress,
  } = bookingConfig;

  /* =======================================================
     SELECTED SERVICE
  ======================================================= */

  const selectedServiceId = searchParams.get("serviceId");

  const products = Array.isArray(data?.products) ? data.products : [];

  const selectedService = products.find(
    (product) => String(product.id) === String(selectedServiceId),
  );

  /* =======================================================
     STATE
  ======================================================= */

  const [submitted, setSubmitted] = useState(false);

  const [placing, setPlacing] = useState(false);

  const [whatsappUrl, setWhatsappUrl] = useState("");

  const [orderId, setOrderId] = useState("");

  const FORM_STORAGE_KEY = `indocia-booking-form-${slug}`;

  const [form, setForm] = useState({
    name: "",
    phone: "",
    date: "",
    time: "",
    guests: "2",
    address: "",
    notes: "",
  });

  const [formLoaded, setFormLoaded] = useState(false);

  /* =======================================================
   RESTORE SAVED FORM
======================================================= */

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(FORM_STORAGE_KEY);

      if (saved) {
        const parsed = JSON.parse(saved);

        setForm((current) => ({
          ...current,
          ...parsed,
        }));
      }
    } catch (error) {
      console.error("Failed to restore booking form:", error);
    } finally {
      setFormLoaded(true);
    }
  }, [FORM_STORAGE_KEY]);

  /* =======================================================
   SAVE FORM WHILE USER IS TYPING
======================================================= */

  useEffect(() => {
    if (!formLoaded) return;

    try {
      sessionStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(form));
    } catch (error) {
      console.error("Failed to save booking form:", error);
    }
  }, [form, formLoaded, FORM_STORAGE_KEY]);

  /* =======================================================
     BUSINESS HOURS
  ======================================================= */

  const openingTime = t?.businessHours?.open;

  const closingTime = t?.businessHours?.close;

  /* =======================================================
     UPDATE FIELD
  ======================================================= */

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  /* =======================================================
     GENERATE TIME SLOTS
  ======================================================= */

  function generateTimeSlots(selectedDate) {
    if (!selectedDate || !openingTime || !closingTime) {
      return [];
    }

    const openMinutes = timeToMinutes(openingTime);

    const closeMinutes = timeToMinutes(closingTime);

    const today = getLocalDateString();

    const isToday = selectedDate === today;

    let startMinutes = openMinutes;

    if (isToday) {
      const now = new Date();

      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      startMinutes = Math.ceil(currentMinutes / 15) * 15;

      startMinutes = Math.max(startMinutes, openMinutes);
    }

    const slots = [];

    const lastSlot = closeMinutes - 15;

    for (let minutes = startMinutes; minutes <= lastSlot; minutes += 15) {
      slots.push(minutesToTime(minutes));
    }

    return slots;
  }

  const timeSlots = generateTimeSlots(form.date);

  /* =======================================================
     SUBMIT BOOKING
  ======================================================= */

  async function handleSubmit(e) {
    e.preventDefault();

    if (placing) return;

    /* -----------------------------------------------------
       VALIDATION
    ----------------------------------------------------- */

    if (!form.name.trim()) {
      toast.error("Please enter your name.");
      return;
    }

    if (!form.phone) {
      toast.error("Phone number is required.");
      return;
    }

    if (!/^\d{10}$/.test(form.phone)) {
      toast.error("Please enter a valid 10 digit phone number.");
      return;
    }

    if (!form.date) {
      toast.error("Please select a date.");
      return;
    }

    if (!form.time) {
      toast.error("Please select a time.");
      return;
    }

    if (showGuests) {
      const guests = Number(form.guests || 0);

      if (!Number.isInteger(guests) || guests < 1) {
        toast.error("Please select the number of guests.");
        return;
      }
    }

    if (showAddress && !form.address.trim()) {
      toast.error("Please enter your address.");
      return;
    }

    /*
     * Salon / Spa booking requires a service.
     */
    if (showService && !selectedService) {
      toast.error("Please select a service first.");
      return;
    }

    /* -----------------------------------------------------
       START
    ----------------------------------------------------- */

    setPlacing(true);

    try {
      /*
       * Keep the selected local date/time.
       *
       * Example:
       *
       * 2026-09-07T19:30:00
       */
      const scheduledAt = `${form.date}T${form.time}:00+05:30`;

      /* ---------------------------------------------------
         CUSTOMER
      --------------------------------------------------- */

      const customer = {
        name: form.name.trim(),

        phone: form.phone,

        /*
         * Restaurant / Cafe / Bakery
         */
        guests: showGuests ? Number(form.guests || 1) : null,

        /*
         * Tiffin / Cloud Kitchen
         */
        address: showAddress ? form.address.trim() : "",

        /*
         * Booking does not require a table number.
         */
        tableNumber: "",

        googleMapsUrl: "",
      };

      /* ---------------------------------------------------
         SELECTED SERVICE
      --------------------------------------------------- */

      const service = selectedService
        ? {
            id: selectedService.id,

            name: selectedService.name,

            price: Number(selectedService.price || 0),

            serviceType: selectedService.serviceType || null,
          }
        : null;

      /* ---------------------------------------------------
         BOOKING API
      --------------------------------------------------- */

      const res = await fetch("/api/booking", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          tenantSlug: slug,

          customer,

          bookingType,

          scheduledAt,

          notes: form.notes.trim(),

          occasion: "",

          service,
        }),
      });

      /* ---------------------------------------------------
         RESPONSE
      --------------------------------------------------- */

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result?.error || "Failed to create booking");
      }

      /* ---------------------------------------------------
         BOOKING ID
      --------------------------------------------------- */

      const createdBookingId =
        result?.bookingId || result?.orderId || result?.id || "";

      setOrderId(createdBookingId);

      /* ---------------------------------------------------
         WHATSAPP
      --------------------------------------------------- */

      const returnedWhatsappUrl =
        result?.whatsappUrl || result?.whatsappURL || result?.whatsapp || "";

      setWhatsappUrl(returnedWhatsappUrl);

      /* ---------------------------------------------------
         SUCCESS
      --------------------------------------------------- */

      setSubmitted(true);

      try {
        sessionStorage.removeItem(FORM_STORAGE_KEY);
      } catch (error) {
        console.error("Failed to clear booking form:", error);
      }

      /*
       * Automatically open WhatsApp,
       * same behavior as CartPage.
       */
      if (returnedWhatsappUrl) {
        window.open(returnedWhatsappUrl, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      console.error("Booking creation failed:", error);

      toast.error(
        error?.message || "Failed to create booking. Please try again.",
      );
    } finally {
      setPlacing(false);
    }
  }

  /* =======================================================
     SUCCESS SCREEN
  ======================================================= */

  if (submitted) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
          {/* SUCCESS ICON */}

          <div
            className="mx-auto grid h-16 w-16 place-items-center rounded-full text-white"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            <CheckCircle2 className="h-8 w-8" />
          </div>

          {/* TITLE */}

          <h1 className="mt-6 text-2xl font-black">{successTitle}</h1>

          {/* MESSAGE */}

          <p className="mt-3 text-sm leading-6 text-neutral-500">
            {successMessage}
          </p>

          {/* SUMMARY */}

          <div className="mt-7 space-y-2 text-left text-sm">
            {/* DATE */}

            <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
              <span className="text-neutral-500">Date</span>

              <b>{form.date}</b>
            </div>

            {/* TIME */}

            <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
              <span className="text-neutral-500">Time</span>

              <b>{formatTime(form.time)}</b>
            </div>

            {/* GUESTS */}

            {showGuests && (
              <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
                <span className="text-neutral-500">Guests</span>

                <b>{form.guests}</b>
              </div>
            )}

            {/* SERVICE */}

            {showService && selectedService && (
              <div className="flex justify-between gap-4 rounded-xl bg-neutral-50 p-3">
                <span className="text-neutral-500">Service</span>

                <b className="max-w-[60%] text-right">{selectedService.name}</b>
              </div>
            )}

            {/* ADDRESS */}

            {showAddress && form.address && (
              <div className="flex justify-between gap-4 rounded-xl bg-neutral-50 p-3">
                <span className="text-neutral-500">Address</span>

                <b className="max-w-[60%] text-right">{form.address}</b>
              </div>
            )}
          </div>

          {/* WHATSAPP */}

          {whatsappUrl && (
            <button
              type="button"
              onClick={() =>
                window.open(whatsappUrl, "_blank", "noopener,noreferrer")
              }
              className="mt-6 flex h-12 w-full items-center justify-center rounded-2xl font-bold text-white"
              style={{
                backgroundColor: "#25D366",
              }}
            >
              <MessageCircle className="mr-2 h-5 w-5" />
              Open WhatsApp Again
              <ExternalLink className="ml-2 h-4 w-4" />
            </button>
          )}

          <p className="mt-3 text-center text-xs leading-5 text-neutral-500">
            {whatsappMessage}
          </p>

          {/* HOME */}

          <Link
            href={getTenantUrl(slug, "")}
            className="mt-5 block rounded-2xl py-4 font-bold text-white"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            Back to {t.name}
          </Link>

          {/* REFERENCE */}

          {orderId && (
            <p className="mt-3 text-[11px] text-neutral-400">
              Reference: {orderId}
            </p>
          )}
        </div>
      </main>
    );
  }

  /* =======================================================
     MAIN PAGE
  ======================================================= */

  return (
    <main className="min-h-screen bg-neutral-50 pb-10">
      {/* ===================================================
          HEADER
      =================================================== */}

      <header className="border-b bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          {/* BACK */}

          <button
            type="button"
            onClick={() => router.back()}
            className="flex items-center gap-2 transition hover:opacity-70"
          >
            <ArrowLeft className="h-5 w-5" />

            <span className="text-sm font-black">Back</span>
          </button>

          {/* HEADER LABEL */}

          <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            {headerLabel}
          </span>
        </div>
      </header>

      {/* ===================================================
          CONTENT
      =================================================== */}

      <div className="mx-auto max-w-3xl px-4 py-8 md:py-14">
        {/* =================================================
            INTRO
        ================================================= */}

        <div className="mb-8">
          <div
            className="grid h-14 w-14 place-items-center rounded-2xl text-white"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            <CalendarDays className="h-6 w-6" />
          </div>

          <h1 className="mt-6 text-4xl font-black tracking-tight">{title}</h1>

          <p className="mt-3 text-neutral-500">{subtitle}</p>
        </div>

        {/* =================================================
            BUSINESS INFORMATION
        ================================================= */}

        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          {/* HOURS */}

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 text-neutral-400" />

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Opening Hours
                </div>

                <div className="mt-1 text-sm font-bold">
                  {openingTime && closingTime
                    ? `${formatTime(openingTime)} - ${formatTime(closingTime)}`
                    : "Contact us for timings"}
                </div>
              </div>
            </div>
          </div>

          {/* LOCATION */}

          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 text-neutral-400" />

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Location
                </div>

                <div className="mt-1 line-clamp-2 text-sm font-bold">
                  {t.address || "Contact us for location"}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================
            SELECTED SERVICE
        ================================================= */}

        {showService && (
          <div className="mb-6 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm">
            {selectedService ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                    Selected Service
                  </div>

                  <button
                    type="button"
                    onClick={() => router.back()}
                    className="text-sm font-bold transition hover:opacity-70"
                    style={{
                      color: t.primaryColor || "#111827",
                    }}
                  >
                    Change service
                  </button>
                </div>

                <div className="mt-3 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-black">
                      {selectedService.name}
                    </h2>

                    {selectedService.description && (
                      <p className="mt-1 text-sm leading-5 text-neutral-500">
                        {selectedService.description}
                      </p>
                    )}
                  </div>

                  {selectedService.price != null && (
                    <div
                      className="shrink-0 text-lg font-black"
                      style={{
                        color: t.primaryColor || "#111827",
                      }}
                    >
                      ₹{Number(selectedService.price).toLocaleString("en-IN")}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                    Service
                  </div>

                  <h2 className="mt-1 text-lg font-black">Select a service</h2>

                  <p className="mt-1 text-sm text-neutral-500">
                    Choose the service you want to book.
                  </p>
                </div>

                <Link
                  href={getTenantUrl(slug, "/services")}
                  className="shrink-0 rounded-xl px-4 py-3 text-sm font-black text-white transition hover:opacity-90"
                  style={{
                    backgroundColor: t.primaryColor || "#111827",
                  }}
                >
                  Select Service
                </Link>
              </div>
            )}
          </div>
        )}

        {/* =================================================
            FORM
        ================================================= */}

        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white p-5 shadow-sm md:p-8"
        >
          <div className="grid gap-5 md:grid-cols-2">
            {/* NAME */}

            <div>
              <label className="mb-2 block text-sm font-bold">Your Name</label>

              <input
                required
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="Enter your name"
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none transition focus:border-neutral-400"
              />
            </div>

            {/* PHONE */}

            <div>
              <label className="mb-2 block text-sm font-bold">
                Phone Number
              </label>

              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.phone}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "");

                  if (value.length <= 10) {
                    updateField("phone", value);
                  }
                }}
                placeholder="9876543210"
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none transition focus:border-neutral-400"
              />
            </div>

            {/* DATE */}

            <div>
              <label className="mb-2 block text-sm font-bold">Date</label>

              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => {
                  setForm((current) => ({
                    ...current,
                    date: e.target.value,
                    time: "",
                  }));
                }}
                min={getLocalDateString()}
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none transition focus:border-neutral-400"
              />
            </div>

            {/* TIME */}

            <div>
              <label className="mb-2 block text-sm font-bold">Time</label>

              <select
                required
                value={form.time}
                onChange={(e) => updateField("time", e.target.value)}
                disabled={!form.date || timeSlots.length === 0}
                className="h-12 w-full rounded-xl border border-neutral-200 bg-white px-4 outline-none transition focus:border-neutral-400 disabled:bg-neutral-100 disabled:text-neutral-400"
              >
                <option value="">
                  {!form.date
                    ? "Select a date first"
                    : timeSlots.length === 0
                      ? "Closed for the selected date"
                      : "Select a time"}
                </option>

                {timeSlots.map((time) => (
                  <option key={time} value={time}>
                    {formatTime(time)}
                  </option>
                ))}
              </select>

              {openingTime && closingTime && (
                <p className="mt-1.5 text-xs text-neutral-500">
                  Available between {formatTime(openingTime)} and{" "}
                  {formatTime(closingTime)}
                </p>
              )}
            </div>

            {/* GUESTS */}

            {showGuests && (
              <div>
                <label className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <Users className="h-4 w-4" />
                  Number of Guests
                </label>

                <select
                  value={form.guests}
                  onChange={(e) => updateField("guests", e.target.value)}
                  className="h-12 w-full rounded-xl border border-neutral-200 bg-white px-4 outline-none transition focus:border-neutral-400"
                >
                  {Array.from(
                    {
                      length: 12,
                    },
                    (_, i) => i + 1,
                  ).map((number) => (
                    <option key={number} value={number}>
                      {number} {number === 1 ? "Guest" : "Guests"}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* ADDRESS */}

            {showAddress && (
              <div className="md:col-span-2">
                <label className="mb-2 block text-sm font-bold">Address</label>

                <textarea
                  required
                  rows={3}
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  placeholder="Enter your complete address"
                  className="w-full rounded-xl border border-neutral-200 px-4 py-3 outline-none transition focus:border-neutral-400"
                />
              </div>
            )}

            {/* NOTES */}

            <div className={showGuests ? "" : "md:col-span-2"}>
              <label className="mb-2 block text-sm font-bold">
                {notesLabel}
              </label>

              <input
                value={form.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder={notesPlaceholder}
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none transition focus:border-neutral-400"
              />
            </div>
          </div>

          {/* =================================================
              SUBMIT
          ================================================= */}

          <button
            type="submit"
            disabled={placing}
            className="mt-7 flex h-14 w-full items-center justify-center gap-2 rounded-2xl font-black text-white shadow-lg transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            {placing ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Creating request...
              </>
            ) : (
              <>
                <MessageCircle className="h-5 w-5" />

                {submitLabel}
              </>
            )}
          </button>

          {/* PHONE */}

          {t.phone && (
            <a
              href={`tel:+91-${t.phone}`}
              className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-neutral-500 transition hover:text-neutral-800"
            >
              <Phone className="h-4 w-4" />
              Prefer calling? +91-
              {t.phone}
            </a>
          )}
        </form>
      </div>
    </main>
  );
}
