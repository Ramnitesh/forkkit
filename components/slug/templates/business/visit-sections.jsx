"use client";

/* Booking banner, location, rating and footer. */

import Link from "next/link";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Facebook,
  Instagram,
  MapPin,
  MessageCircleMore,
  Phone,
  Star,
} from "lucide-react";
import { getGoogleMapsUrl } from "@/lib/business/navigation";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { normalizePhone, whatsappNumber as waNumber } from "@/lib/core/phone";
import IndociaFooter from "@/components/slug/common/indocia-footer";

export function BusinessVisit({
  t,
  config,
  canBook,
  hasSocialLinks,
  tenantUrl,
}) {
  return (
    <>
      {/* =====================================================
          BOOKING CTA (restaurant / cafe / salon / spa only)
      ===================================================== */}
      {canBook && (
        <section
          className="relative overflow-hidden py-20 text-white md:py-28"
          style={{
            backgroundColor: t.primaryColor || "#111827",
          }}
        >
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />

          <div className="absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-black/20 blur-3xl" />

          <div className="relative mx-auto flex max-w-6xl flex-col items-center justify-between gap-8 px-4 text-center md:flex-row md:px-8 md:text-left">
            <div className="max-w-2xl">
              <p
                className="text-sm font-bold uppercase tracking-[0.18em] text-white/60"
                style={{ color: getReadableColor(t.primaryColor || "#111827") }}
              >
                {config.bookingLabel}
              </p>

              <h2
                className="mt-3 text-3xl font-black md:text-5xl"
                style={{ color: getReadableColor(t.primaryColor || "#111827") }}
              >
                Make your next visit special.
              </h2>

              <p
                className="mt-4 max-w-xl text-white/75 md:text-lg"
                style={{ color: getReadableColor(t.primaryColor || "#111827") }}
              >
                {config.bookingText}
              </p>
            </div>

            <Link href={tenantUrl(config.secondaryPath)}>
              <motion.div
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                className="flex min-w-[220px] items-center justify-center gap-2 rounded-2xl bg-white px-7 py-4 font-bold shadow-2xl"
                style={{
                  background: t.accentColor,
                  color: t.primaryColor || "#111827",
                }}
              >
                <CalendarDays className="h-5 w-5" />
                {config.secondaryAction}
              </motion.div>
            </Link>
          </div>
        </section>
      )}
      {/* =====================================================
          CONTACT / LOCATION
      ===================================================== */}
      <section className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
        <div className="grid gap-6 md:grid-cols-2">
          {/* LOCATION */}

          <div className="rounded-3xl bg-white p-7 shadow-sm md:p-10">
            <a
              href={getGoogleMapsUrl(t.name, t.address)}
              target="_blank"
              rel="noopener noreferrer"
              className="block cursor-pointer"
            >
              <div
                className="grid h-12 w-12 place-items-center rounded-2xl text-white"
                style={{
                  backgroundColor: t.primaryColor || "#111827",
                  color: getReadableColor(t.primaryColor || "#111827"),
                }}
              >
                <MapPin className="h-5 w-5" />
              </div>

              <h3 className="mt-6 text-2xl font-black">Get Direction</h3>

              <p className="mt-3 leading-7 text-neutral-500 hover:text-neutral-700">
                {t.address || "Contact us for our location."}
              </p>
            </a>
            {t.phone && (
              <Link
                href={`tel:${normalizePhone(t.phone)}`}
                className="mt-5 inline-flex items-center gap-2 font-semibold"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#ffffff"),
                }}
              >
                <Phone className="h-4 w-4" />
                {normalizePhone(t.phone)}
              </Link>
            )}
          </div>

          {/* GOOGLE RATING */}

          <div className="rounded-3xl bg-white p-7 shadow-sm md:p-10">
            <div
              className="grid h-12 w-12 place-items-center rounded-2xl text-white"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              <Star className="h-5 w-5 fill-current" />
            </div>

            <h3 className="mt-6 text-2xl font-black">Google rating</h3>

            <div className="mt-5 rounded-2xl bg-neutral-50 p-5">
              {t.googleRating?.rating !== undefined ? (
                <>
                  <p className="text-sm text-neutral-500">
                    <span className="text-2xl font-black">
                      {t.googleRating.rating}
                    </span>{" "}
                    <small className="text-neutral-400">
                      ({t.googleRating.userRatingCount || 0}{" "}
                      {t.googleRating.userRatingCount === 1
                        ? "review"
                        : "reviews"}
                      )
                    </small>
                  </p>
                  <a
                    href={t.googleRating.googleMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex font-semibold underline underline-offset-2 hover:underline"
                    title="View reviews on Google Maps"
                  >
                    View on Google Maps
                  </a>
                </>
              ) : (
                <>
                  <p className="text-sm text-neutral-500">
                    See what our customers say on Google.
                  </p>
                  <a
                    href={getGoogleMapsUrl(t.name, t.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex font-semibold underline underline-offset-2 hover:underline"
                  >
                    Rate us on Google
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
      {/* =====================================================
          FOOTER
      ===================================================== */}
      <footer className="border-t bg-white text-neutral-900">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-3 md:px-8">
          <div>
            <div className="flex items-center gap-3">
              {t.logo ? (
                <img
                  src={t.logo}
                  alt={t.name}
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : (
                <div
                  className="grid h-12 w-12 place-items-center rounded-full text-lg font-black text-white md:h-14 md:w-14"
                  style={{
                    backgroundColor: t.primaryColor || "#111827",
                    color: getReadableColor(t.primaryColor || "#111827"),
                  }}
                >
                  {(t.name || "B").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-lg font-black md:text-xl">
                  {t.name}
                </div>

                {t.tagline && (
                  <p className="max-w-sm text-sm leading-6 text-neutral-500">
                    {t.tagline}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-bold">Contact</h3>

            <div className="mt-4 space-y-3 text-sm text-neutral-500">
              {t.address && (
                <a
                  href={getGoogleMapsUrl(t.name, t.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex gap-2 hover:underline"
                >
                  <MapPin className="h-4 w-4 shrink-0" />
                  <span>{t.address}</span>
                </a>
              )}

              {t.whatsappNumber && (
                <Link
                  href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                  className="flex items-center gap-2"
                >
                  <MessageCircleMore className="h-4 w-4" />
                  {normalizePhone(t.whatsappNumber)}
                </Link>
              )}
              {t.phone && (
                <Link
                  href={`tel:${normalizePhone(t.phone)}`}
                  className="flex items-center gap-2"
                >
                  <Phone className="h-4 w-4" />
                  {normalizePhone(t.phone)}
                </Link>
              )}
              {t.email && (
                <a
                  href={`mailto:${t.email}`}
                  className="flex items-center gap-2"
                >
                  <span>📧</span>
                  {t.email}
                </a>
              )}
            </div>
          </div>

          {hasSocialLinks && (
            <div>
              <h3 className="font-bold">Follow us</h3>

              <div className="mt-4 flex gap-3">
                {t.socialLinks?.instagram && (
                  <a
                    href={t.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="grid h-10 w-10 place-items-center rounded-full transition hover:scale-105 bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <Instagram className="h-4 w-4" />
                  </a>
                )}

                {t.socialLinks?.facebook && (
                  <a
                    href={t.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="grid h-10 w-10 place-items-center rounded-full transition hover:scale-105 bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <Facebook className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
        <IndociaFooter primaryColor={getReadableTextColor(t.primaryColor)} />
      </footer>
    </>
  );
}
