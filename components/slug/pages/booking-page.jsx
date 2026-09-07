"use client";

import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  Users,
  CheckCircle2,
  Phone,
  MapPin,
} from "lucide-react";

import { getTenantUrl } from "@/lib/navigation";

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

export default function BookingPage({
  data,
  slug,
  businessType = "restaurant",
}) {
  const t = data?.tenant || {};

  const searchParams = useSearchParams();
  const router = useRouter();

  const selectedServiceId = searchParams.get("serviceId");

  const products = Array.isArray(data?.products) ? data.products : [];

  const selectedService = products.find(
    (product) => String(product.id) === String(selectedServiceId),
  );

  const template = String(
    t?.template || businessType || "restaurant",
  ).toLowerCase();

  const isRestaurant =
    template === "restaurant" ||
    template === "bakery" ||
    template === "tiffin" ||
    template === "cloud_kitchen";

  const isSalon = template === "salon" || template === "spa";

  const isSpa = template === "spa";

  const title = isRestaurant
    ? "Book a Table"
    : isSpa
      ? "Book a Treatment"
      : "Book an Appointment";

  const subtitle = isRestaurant
    ? "Reserve your table and enjoy your visit."
    : isSpa
      ? "Choose a convenient time for your treatment."
      : "Choose a convenient time for your appointment.";

  const successType = isRestaurant
    ? "table booking"
    : isSpa
      ? "treatment appointment"
      : "appointment request";

  const notesLabel = isRestaurant
    ? "Special Request"
    : isSpa
      ? "Treatment Notes"
      : "Additional Notes";

  const notesPlaceholder = isRestaurant
    ? "Birthday, anniversary..."
    : isSpa
      ? "Anything we should know?"
      : "Anything we should know?";

  const submitLabel = isRestaurant
    ? "Request Table"
    : isSpa
      ? "Request Treatment"
      : "Request Appointment";

  const bookingButtonLabel = isRestaurant
    ? "Book a Table"
    : isSpa
      ? "Book Treatment"
      : "Book Appointment";

  const [submitted, setSubmitted] = useState(false);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    date: "",
    time: "",
    guests: "2",
    notes: "",
  });

  const openingTime = t.businessHours?.open;
  const closingTime = t.businessHours?.close;

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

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

  function handleSubmit(e) {
    e.preventDefault();

    setSubmitted(true);
  }

  if (submitted) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
          <div
            className="mx-auto grid h-16 w-16 place-items-center rounded-full text-white"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <h1 className="mt-6 text-2xl font-black">Request received</h1>

          <p className="mt-3 text-sm leading-6 text-neutral-500">
            Thank you, {form.name}. We have received your {successType}.
          </p>

          <div className="mt-7 space-y-2 text-left text-sm">
            <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
              <span className="text-neutral-500">Date</span>

              <b>{form.date}</b>
            </div>

            <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
              <span className="text-neutral-500">Time</span>

              <b>{formatTime(form.time)}</b>
            </div>

            {isRestaurant && (
              <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
                <span className="text-neutral-500">Guests</span>

                <b>{form.guests}</b>
              </div>
            )}
          </div>

          <Link
            href={getTenantUrl(slug, "")}
            className="mt-7 block rounded-2xl py-4 font-bold text-white"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            Back to {t.name}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-neutral-50 pb-10">
      <header className="border-b bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="text-sm font-black">Back</span>
          </button>

          <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            {isRestaurant
              ? "Table Booking"
              : isSpa
                ? "Treatment Booking"
                : "Appointment"}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-8 md:py-14">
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
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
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

        {isSalon && selectedService && (
          <div className="mb-6 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm">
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
                <h2 className="text-lg font-black">{selectedService.name}</h2>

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
                  ₹{selectedService.price}
                </div>
              )}
            </div>
          </div>
        )}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white p-5 shadow-sm md:p-8"
        >
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-bold">Your Name</label>

              <input
                required
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="Enter your name"
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                Phone Number
              </label>

              <input
                required
                type="tel"
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                placeholder="Enter phone number"
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">Date</label>

              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => {
                  updateField("date", e.target.value);

                  updateField("time", "");
                }}
                min={getLocalDateString()}
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">Time</label>

              <select
                required
                value={form.time}
                onChange={(e) => updateField("time", e.target.value)}
                disabled={!form.date || timeSlots.length === 0}
                className="h-12 w-full rounded-xl border border-neutral-200 bg-white px-4 outline-none focus:border-neutral-400 disabled:bg-neutral-100 disabled:text-neutral-400"
              >
                <option value="">
                  {!form.date
                    ? "Select a date first"
                    : timeSlots.length === 0
                      ? "No available times"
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

            {isRestaurant && (
              <div>
                <label className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <Users className="h-4 w-4" />
                  Number of Guests
                </label>

                <select
                  value={form.guests}
                  onChange={(e) => updateField("guests", e.target.value)}
                  className="h-12 w-full rounded-xl border border-neutral-200 bg-white px-4 outline-none"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((number) => (
                    <option key={number} value={number}>
                      {number} {number === 1 ? "Guest" : "Guests"}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={isRestaurant ? "" : "md:col-span-2"}>
              <label className="mb-2 block text-sm font-bold">
                {notesLabel}
              </label>

              <input
                value={form.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder={notesPlaceholder}
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
              />
            </div>
          </div>

          <button
            type="submit"
            className="mt-7 flex h-14 w-full items-center justify-center gap-2 rounded-2xl font-black text-white shadow-lg transition hover:-translate-y-0.5"
            style={{
              backgroundColor: t.primaryColor || "#111827",
            }}
          >
            <CalendarDays className="h-5 w-5" />
            {submitLabel}
          </button>

          {t.phone && (
            <a
              href={`tel:+91-${t.phone}`}
              className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-neutral-500"
            >
              <Phone className="h-4 w-4" />
              Prefer calling? +91-{t.phone}
            </a>
          )}
        </form>
      </div>
    </main>
  );
}
