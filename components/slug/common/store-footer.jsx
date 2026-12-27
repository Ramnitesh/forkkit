"use client";

import IndociaFooter from "@/components/slug/common/indocia-footer";
import { isAlwaysOpenTemplate } from "@/lib/business/business-capabilities";
import { isDayOpenAllDay, isOpenAroundTheClock } from "@/lib/business/business-hours";
import { storeNow } from "@/lib/core/store-time.mjs";
import {
  Clock,
  Mail,
  MapPin,
  Phone,
  Star,
  MessageCircleMore,
  ChevronRight,
} from "lucide-react";
import { Facebook, Instagram } from "@/components/common/brand-icons";
import { getGoogleMapsUrl } from "@/lib/business/navigation";
import { normalizePhone, whatsappNumber as waNumber } from "@/lib/core/phone";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";
import TodayHours from "@/components/slug/common/today-hours";

/* Compact Google rating: the score when known, else a prompt to rate. */
function GoogleRating({ t, primaryColor }) {
  const rating = t.googleRating;
  const hasRating = rating?.rating !== undefined && rating?.rating !== null;
  const href = hasRating
    ? rating.googleMapsUri || getGoogleMapsUrl(t.name, t.address)
    : getGoogleMapsUrl(t.name, t.address);

  if (!hasRating && !t.address) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="View reviews on Google Maps"
      className="mt-3 flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs leading-5 text-slate-600 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900 sm:max-w-sm"
    >
      <Star
        className="h-4 w-4 shrink-0 fill-current"
        style={{ color: primaryColor }}
      />
      {hasRating ? (
        <span>
          <span className="text-sm font-black text-slate-900">
            {rating.rating}
          </span>{" "}
          on Google
          <span className="text-slate-400">
            {" "}
            ({rating.userRatingCount || 0}{" "}
            {rating.userRatingCount === 1 ? "review" : "reviews"})
          </span>
        </span>
      ) : (
        <span className="font-semibold" style={{ color: primaryColor }}>
          Rate us on Google
        </span>
      )}
    </a>
  );
}

/* GSTIN, legal name, registered address and licences from the business's tax settings. */
function LegalInfo({ info }) {
  if (!info) return null;

  const items = [
    info.gstin && ["GSTIN", info.gstin],
    ...info.licences.map((item) => [item.label, item.number]),
  ].filter(Boolean);

  return (
    <div className="mt-6 border-t border-slate-100 pt-4 text-[11px] leading-5 text-slate-500">
      {info.legalName && <p className="font-semibold text-slate-700">{info.legalName}</p>}
      {info.registeredAddress && <p>{info.registeredAddress}</p>}
      {items.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-x-4">
          {items.map(([label, value]) => (
            <span key={`${label}-${value}`}>
              {label}: <span className="font-medium text-slate-700">{value}</span>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/*
 * Store introduction, contact details, opening hours, social links and the
 * Google rating. Shared by every storefront template; each prop falls back to
 * a value derived from the store, so `<StoreFooter t={t} />` is enough.
 * `flush` removes the top margin when a white section sits directly above, and
 * `showGoogleRating={false}` hides the rating.
 */
export default function StoreFooter({
  t,
  primaryColor: primaryColorProp,
  hideHours: hideHoursProp,
  hasSocialLinks: hasSocialLinksProp,
  flush = false,
  showGoogleRating = true,
  id,
}) {
  const primaryColor = primaryColorProp ?? (t.primaryColor || "#334155");
  const hasSocialLinks =
    hasSocialLinksProp ?? Object.values(t.socialLinks || {}).some(Boolean);
  /* Always-open stores hide the hours chip unless a 24h schedule is set. */
  const hideHours =
    hideHoursProp ??
    ((isAlwaysOpenTemplate(t.template) ||
      isAlwaysOpenTemplate(t.industry) ||
      isOpenAroundTheClock(t.businessHours)) &&
      !isDayOpenAllDay(t.businessHours, storeNow()));

  const ratingShown = showGoogleRating && (t.googleRating?.rating != null || t.address);
  /* Store + contact, plus hours, social and Google rating when they apply. */
  const columns = 2 + (hideHours ? 0 : 1) + (hasSocialLinks ? 1 : 0) + (ratingShown ? 1 : 0);
  const columnClass =
    columns >= 5
      ? "lg:grid-cols-[1.35fr_1fr_1fr_1fr_1fr]"
      : columns === 4
        ? "lg:grid-cols-[1.35fr_1fr_1fr_1fr]"
        : "lg:grid-cols-[1.35fr_1fr_1fr]";

  return (
    <footer
      id={id}
      className={`scroll-mt-40 border-t border-slate-200 bg-white ${flush ? "" : "mt-2"}`}
    >
      <div className="mx-auto max-w-7xl px-3 pb-5 pt-6 sm:px-4 sm:pb-6 sm:pt-8">
        <div className={`grid gap-5 sm:grid-cols-2 lg:gap-8 ${columnClass}`}>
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
                <h2 className="truncate text-lg font-extrabold tracking-tight text-slate-900">
                  {t.name || "Our Store"}
                </h2>
                {t.tagline && (
                  <p className="mt-0.5 line-clamp-2 text-sm leading-5 text-slate-500">
                    {t.tagline}
                  </p>
                )}
              </div>
            </div>
            {t.address && (
              <a
                href={getGoogleMapsUrl(t.name, t.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex items-start sm:max-w-sm gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs leading-5 text-slate-600 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900"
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
          <div className="border-t border-slate-100 pt-4 sm:border-t-0 sm:pt-0">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
              Contact us
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {t.phone && (
                <a
                  href={`tel:${normalizePhone(t.phone)}`}
                  className="flex min-w-fit flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
                >
                  <Phone className="h-4 w-4" />
                  Call
                </a>
              )}
              {t.whatsappNumber && (
                <a
                  href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-fit flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
                >
                  <MessageCircleMore className="h-4 w-4" />
                  WhatsApp
                </a>
              )}
              {t.email && (
                <a
                  href={`mailto:${t.email}`}
                  title={t.email}
                  className="flex min-w-fit flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
                >
                  <Mail className="h-4 w-4" />
                  Email
                </a>
              )}
            </div>
          </div>

          {/* Business hours */}
          {!hideHours && (
            <div className="border-t border-slate-100 pt-4 sm:border-t-0 sm:pt-0">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                Opening hours
              </h3>
              <WeeklyHoursPopup businessHours={t.businessHours}>
                <button
                  type="button"
                  className="mt-3 flex w-full sm:max-w-xs items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-left transition hover:border-slate-200 hover:bg-slate-50"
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
            </div>
          )}

          {/* Social presence */}
          {hasSocialLinks && (
            <div className="border-t border-slate-100 pt-4 sm:border-t-0 sm:pt-0">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                Stay connected
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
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
          {/* Google rating, its own section after "Stay connected" */}
          {ratingShown && (
            <div className="border-t border-slate-100 pt-4 sm:border-t-0 sm:pt-0">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                Google rating
              </h3>
              <GoogleRating t={t} primaryColor={primaryColor} />
            </div>
          )}
        </div>

        <LegalInfo info={t.legalInfo} />
      </div>
      <IndociaFooter primaryColor={primaryColor} />
    </footer>
  );
}
