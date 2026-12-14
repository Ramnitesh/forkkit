"use client";

import IndociaFooter from "@/components/slug/common/indocia-footer";
import {
  Clock,
  MapPin,
  Phone,
  Instagram,
  Facebook,
  MessageCircleMore,
  ChevronRight,
} from "lucide-react";
import { getGoogleMapsUrl } from "@/lib/business/navigation";
import { normalizePhone, whatsappNumber as waNumber } from "@/lib/core/phone";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";
import TodayHours from "@/components/slug/common/today-hours";

/* Store introduction, contact details, opening hours and social links. */
export default function StoreFooter({
  t,
  primaryColor,
  hideHours,
  hasSocialLinks,
}) {
  return (
    <footer className="mt-14 border-t border-slate-200 bg-white sm:mt-20">
      <div className="mx-auto max-w-[1500px] px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-14 lg:px-10">
        <div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr] lg:gap-10">
          {/* Brand and store introduction */}
          <div className="min-w-0 lg:pr-8">
            <div className="flex items-center gap-3">
              {t.logo ? (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-slate-100 bg-white p-1.5 shadow-sm">
                  <img
                    src={t.logo}
                    alt={`${t.name || "Store"} logo`}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl font-black"
                  style={{
                    backgroundColor: `${primaryColor}15`,
                    color: primaryColor,
                  }}
                >
                  {(t.name || "S").trim().charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  Visit our store
                </p>
                <h2 className="mt-1 truncate text-lg font-extrabold tracking-tight text-slate-900">
                  {t.name || "Our Store"}
                </h2>
              </div>
            </div>
            {t.tagline && (
              <p className="mt-4 max-w-sm text-sm leading-6 text-slate-500">
                {t.tagline}
              </p>
            )}
            {t.address && (
              <a
                href={getGoogleMapsUrl(t.name, t.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 flex max-w-sm items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs leading-5 text-slate-600 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900"
              >
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: primaryColor }}
                />
                <span>
                  {t.address}
                  <span
                    className="mt-1 block font-semibold"
                    style={{ color: primaryColor }}
                  >
                    Get directions{" "}
                    <ChevronRight className="ml-0.5 inline h-3 w-3" />
                  </span>
                </span>
              </a>
            )}
          </div>

          {/* Contact information */}
          <div className="border-t border-slate-100 pt-6 sm:border-t-0 sm:pt-0">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
              Contact us
            </h3>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              We would be happy to hear from you.
            </p>
            <div className="mt-4 space-y-3">
              {t.phone && (
                <a
                  href={`tel:${normalizePhone(t.phone)}`}
                  className="inline-flex items-center justify-center rounded-full border border-slate-950 bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-900"
                >
                  <Phone className="h-4 w-4 mr-2" />
                  Call Us
                </a>
              )}
              {t.whatsappNumber && (
                <a
                  href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 text-sm text-slate-600 transition hover:text-slate-950"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-500 transition group-hover:bg-slate-100">
                    <MessageCircleMore className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      WhatsApp
                    </span>
                    <span className="font-semibold">Chat with us</span>
                  </span>
                </a>
              )}
              {t.email && (
                <a
                  href={`mailto:${t.email}`}
                  className="group flex items-center gap-3 text-sm text-slate-600 transition hover:text-slate-950"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-500 transition group-hover:bg-slate-100">
                    <span className="text-base font-bold">@</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Email
                    </span>
                    <span className="break-all font-semibold">{t.email}</span>
                  </span>
                </a>
              )}
            </div>
          </div>

          {/* Business hours */}
          {!hideHours && (
            <div className="border-t border-slate-100 pt-6 sm:border-t-0 sm:pt-0">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                Opening hours
              </h3>
              <p className="mt-2 text-xs leading-5 text-slate-400">
                Plan your visit with us.
              </p>
              <WeeklyHoursPopup businessHours={t.businessHours}>
                <button
                  type="button"
                  className="mt-4 flex w-full max-w-xs items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-left transition hover:border-slate-200 hover:bg-slate-50"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-slate-500 shadow-sm">
                    <Clock className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Today's schedule
                    </span>
                    <span className="mt-0.5 block text-xs font-bold text-slate-700">
                      <TodayHours businessHours={t.businessHours} />
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </WeeklyHoursPopup>
              <p className="mt-3 text-[11px] leading-5 text-slate-400">
                Tap to view the full weekly schedule.
              </p>
            </div>
          )}

          {/* Social presence */}
          {hasSocialLinks && (
            <div className="border-t border-slate-100 pt-6 sm:border-t-0 sm:pt-0">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                Stay connected
              </h3>
              <p className="mt-2 text-xs leading-5 text-slate-400">
                Follow us for updates, offers and more.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {t.socialLinks?.instagram && (
                  <a
                    href={t.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                  >
                    <Instagram className="h-[18px] w-[18px]" />
                  </a>
                )}
                {t.socialLinks?.facebook && (
                  <a
                    href={t.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                  >
                    <Facebook className="h-[18px] w-[18px]" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      <IndociaFooter primaryColor={primaryColor} />
    </footer>
  );
}
