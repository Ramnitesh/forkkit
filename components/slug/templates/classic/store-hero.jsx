"use client";

import { Clock, MapPin, Phone } from "lucide-react";
import { getGoogleMapsUrl } from "@/lib/business/navigation";
import { normalizePhone } from "@/lib/core/phone";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";

/* Banner, store name and the hours / call / directions buttons. */
export default function StoreHero({
  t,
  primaryColor,
  hideHours,
}) {
  return (
    <section
      className="relative isolate overflow-hidden bg-slate-950 text-white"
      style={{
        backgroundImage: t.banner
          ? `url(${t.banner})`
          : `linear-gradient(135deg, ${primaryColor}, #0f172a)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="absolute inset-0 bg-slate-950/55" />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/25 via-slate-950/35 to-slate-950/85" />
      <div className="absolute inset-x-0 top-0 h-px bg-white/20" />

      <div className="relative mx-auto flex min-h-[330px] max-w-[1500px] flex-col items-center justify-end px-4 pb-4 pt-20 text-center sm:min-h-[390px] sm:px-8 sm:pb-5 sm:pt-24 lg:min-h-[430px]">
        <div className="flex w-full max-w-4xl flex-col items-center">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.28em] text-white/70 sm:text-xs">
            Welcome to
          </p>
          <h1 className="max-w-full text-3xl font-black leading-[1.08] tracking-tight drop-shadow sm:text-4xl lg:text-5xl">
            {t.name || "Our Store"}
          </h1>
          {t.tagline && (
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80 sm:mt-4 sm:text-base sm:leading-7">
              {t.tagline}
            </p>
          )}

          {(t.phone || t.address || !hideHours) && (
            <div className="mt-5 flex w-full max-w-3xl flex-wrap items-center justify-center gap-2 border-t border-white/20 pt-4 sm:mt-6 sm:gap-3 sm:pt-4">
              {!hideHours && (
                <WeeklyHoursPopup businessHours={t.businessHours}>
                  <button
                    type="button"
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition hover:border-white/40 hover:bg-white/20 sm:min-h-11 sm:px-5"
                  >
                    <Clock className="h-4 w-4 shrink-0 text-white/80" />
                    Work Hours
                  </button>
                </WeeklyHoursPopup>
              )}
              {t.phone && (
                <a
                  href={`tel:${normalizePhone(t.phone)}`}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/20 sm:min-h-11 sm:px-5"
                >
                  <Phone className="h-4 w-4 text-white/80" />
                  Call Us
                </a>
              )}
              {t.address && (
                <a
                  href={getGoogleMapsUrl(t.name, t.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 max-w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/20 sm:min-h-11 sm:px-5"
                >
                  <MapPin className="h-4 w-4 shrink-0 text-white/80" />
                  Get directions
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
