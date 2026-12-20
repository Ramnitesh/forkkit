"use client";

/* The banner and the three highlights under it. */

import Link from "next/link";
import { motion } from "framer-motion";
import {
  CalendarDays,
  ChevronRight,
  Heart,
  MapPin,
  ShoppingBag,
  Star,
  Truck,
} from "lucide-react";
import { getGoogleMapsUrl } from "@/lib/business/navigation";
import { getReadableColor } from "@/lib/utils";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";

export function BusinessHero({
  t,
  config,
  businessType,
  canBook,
  PrimaryIcon,
  SecondaryIcon,
  businessStatus,
  tenantUrl,
}) {
  return (
    <>
      {/* =====================================================
          HERO
      ===================================================== */}
      <section className="relative min-h-[680px] overflow-hidden md:min-h-[760px]">
        {/* BACKGROUND IMAGE */}

        {t.banner ? (
          <img
            src={t.banner}
            alt={t.name || "Business"}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: "linear-gradient(135deg, #111827, #374151, #111827)",
            }}
          />
        )}

        {/* DARK OVERLAY */}

        <div className="absolute inset-0 bg-black/55" />

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/30" />

        {/* HERO CONTENT */}

        <div className="relative z-10 mx-auto flex min-h-[620px] max-w-7xl items-end px-3 md:min-h-[680px] md:px-4">
          <div className="max-w-3xl text-white">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-white/75 md:text-base">
                {config.eyebrow}
              </p>

              <h1 className="text-5xl font-black leading-[0.95] tracking-tight md:text-7xl">
                {t.name}
              </h1>

              {t.tagline && (
                <p className="mt-5 max-w-2xl text-lg leading-7 text-white/85 md:text-2xl md:leading-9">
                  {t.tagline}
                </p>
              )}

              {/* INFO */}

              <div className="mt-6 flex flex-wrap gap-2">
                {/* Clickable open/closed status -> weekly hours popup */}
                <WeeklyHoursPopup businessHours={t.businessHours}>
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-input bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground backdrop-blur transition-opacity hover:bg-secondary/80 hover:opacity-85"
                  >
                    {businessStatus.label}

                    <ChevronRight className="h-3.5 w-3.5 -rotate-90" />
                  </button>
                </WeeklyHoursPopup>

                {t.address && (
                  <a
                    href={getGoogleMapsUrl(t.name, t.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block cursor-pointer"
                  >
                    <span className="inline-flex max-w-full items-start gap-1 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold backdrop-blur">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 whitespace-normal break-words">
                        {t.address}
                      </span>
                    </span>
                  </a>
                )}
              </div>

              {/* ACTIONS */}

              <div
                className={`mt-8 grid max-w-xl gap-3 ${canBook ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}
              >
                <Link href={tenantUrl(config.primaryPath)}>
                  <motion.div
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex min-h-[62px] w-full items-center justify-between rounded-2xl px-5 py-4 font-bold text-white shadow-xl"
                    style={{
                      backgroundColor: t.primaryColor || "#111827",
                      color: getReadableColor(t.primaryColor || "#111827"),
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2 whitespace-nowrap">
                      <PrimaryIcon className="h-5 w-5 shrink-0" />
                      {config.primaryAction}
                    </span>

                    <ChevronRight className="h-5 w-5 shrink-0" />
                  </motion.div>
                </Link>

                {canBook && (
                  <Link href={tenantUrl(config.secondaryPath)}>
                    <motion.div
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.98 }}
                      className="flex min-h-[62px] w-full items-center justify-between rounded-2xl border border-white/30 bg-white/10 px-5 py-4 font-bold text-white shadow-xl backdrop-blur-md"
                    >
                      <span className="flex min-w-0 items-center gap-2 whitespace-nowrap">
                        <SecondaryIcon className="h-5 w-5 shrink-0" />
                        {config.secondaryAction}
                      </span>

                      <ChevronRight className="h-5 w-5 shrink-0" />
                    </motion.div>
                  </Link>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </section>
      {/* =====================================================
          QUICK INTRO
      ===================================================== */}
      <section className="relative z-10 -mt-8 px-4">
        <div className="mx-auto grid max-w-6xl gap-3 rounded-3xl bg-white p-4 shadow-2xl md:grid-cols-3 md:p-5">
          {/* QUALITY */}
          <div className="flex items-center gap-4 rounded-2xl bg-neutral-50 p-4">
            <div
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              <Star className="h-5 w-5 fill-current" />
            </div>

            <div className="min-w-0">
              <h3 className="font-bold">
                {businessType === "salon" || businessType === "spa"
                  ? "Professional Care"
                  : "Quality First"}
              </h3>

              <p className="mt-0.5 text-sm leading-5 text-neutral-500">
                {config.qualityText}
              </p>
            </div>
          </div>

          {/* EASY ORDERING / BOOKING */}
          <div className="flex items-center gap-4 rounded-2xl bg-neutral-50 p-4">
            <div
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              {businessType === "salon" || businessType === "spa" ? (
                <CalendarDays className="h-5 w-5" />
              ) : (
                <ShoppingBag className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="font-bold">
                {businessType === "salon" || businessType === "spa"
                  ? "Easy Booking"
                  : "Easy Ordering"}
              </h3>

              <p className="mt-0.5 text-sm leading-5 text-neutral-500">
                {businessType === "salon" || businessType === "spa"
                  ? "Book your appointment in just a few clicks."
                  : "Order your favourites quickly and easily."}
              </p>
            </div>
          </div>

          {/* SERVICE / DELIVERY */}
          <div className="flex items-center gap-4 rounded-2xl bg-neutral-50 p-4">
            <div
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              {businessType === "salon" || businessType === "spa" ? (
                <Heart className="h-5 w-5" />
              ) : (
                <Truck className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="font-bold">
                {businessType === "salon" || businessType === "spa"
                  ? "Personalized Service"
                  : "Delivery Partner"}
              </h3>

              <p className="mt-0.5 text-sm leading-5 text-neutral-500">
                {businessType === "salon" || businessType === "spa"
                  ? "Care and service tailored to your needs."
                  : "Convenient delivery to your doorstep."}
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
