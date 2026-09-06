"use client";

import { useState } from "react";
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

export default function BookingPage({
  data,
  slug,
  businessType = "restaurant",
}) {
  const t = data?.tenant || {};

  const isRestaurant =
    businessType === "restaurant" ||
    businessType === "bakery" ||
    businessType === "tiffin";

  const title = isRestaurant ? "Book a Table" : "Book an Appointment";

  const subtitle = isRestaurant
    ? "Reserve your table and enjoy your visit."
    : "Choose a convenient time for your appointment.";

  const [submitted, setSubmitted] = useState(false);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    date: "",
    time: "",
    guests: "2",
    notes: "",
  });

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function handleSubmit(e) {
    e.preventDefault();

    /*
     * For now this is frontend-ready.
     *
     * Later connect this to:
     * POST /api/tenant/:slug/bookings
     */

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
            Thank you, {form.name}. We have received your{" "}
            {isRestaurant ? "table booking" : "appointment request"}.
          </p>

          <div className="mt-7 space-y-2 text-left text-sm">
            <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
              <span className="text-neutral-500">Date</span>
              <b>{form.date}</b>
            </div>

            <div className="flex justify-between rounded-xl bg-neutral-50 p-3">
              <span className="text-neutral-500">Time</span>
              <b>{form.time}</b>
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
      {/* HEADER */}

      <header className="border-b bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4">
          <Link
            href={getTenantUrl(slug, "")}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="h-5 w-5" />

            <span className="text-sm font-black">{t.name}</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-8 md:py-14">
        {/* INTRO */}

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

        {/* BUSINESS INFO */}

        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 text-neutral-400" />

              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Opening Hours
                </div>

                <div className="mt-1 text-sm font-bold">
                  {t.businessHours?.open && t.businessHours?.close
                    ? `${t.businessHours.open} - ${t.businessHours.close}`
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

        {/* FORM */}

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
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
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
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                placeholder="Enter phone number"
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
              />
            </div>

            {/* DATE */}

            <div>
              <label className="mb-2 block text-sm font-bold">Date</label>

              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => updateField("date", e.target.value)}
                min={new Date().toISOString().split("T")[0]}
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
              />
            </div>

            {/* TIME */}

            <div>
              <label className="mb-2 block text-sm font-bold">Time</label>

              <input
                required
                type="time"
                value={form.time}
                onChange={(e) => updateField("time", e.target.value)}
                className="h-12 w-full rounded-xl border border-neutral-200 px-4 outline-none focus:border-neutral-400"
              />
            </div>

            {/* GUESTS */}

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

            {/* NOTES */}

            <div className={isRestaurant ? "" : "md:col-span-2"}>
              <label className="mb-2 block text-sm font-bold">
                {isRestaurant ? "Special Request" : "Additional Notes"}
              </label>

              <input
                value={form.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder={
                  isRestaurant
                    ? "Birthday, anniversary..."
                    : "Anything we should know?"
                }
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
            {isRestaurant ? "Request Table" : "Request Appointment"}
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
