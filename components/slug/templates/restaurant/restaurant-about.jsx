"use client";

import { Clock, MapPin, Phone, Instagram, Facebook, Info } from "lucide-react";
import { normalizePhone, whatsappNumber as waNumber } from "@/lib/core/phone";
import TodayHours from "@/components/slug/common/today-hours";
import { getReadableTextColor } from "@/lib/utils";
import { getGoogleMapsUrl } from "@/lib/business/navigation";

/* About, contact and footer at the bottom of the page. */
export default function RestaurantAbout({
  t,
}) {
  return (
    <>
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 md:px-6">
          <div className="grid gap-8 md:grid-cols-[1.2fr_0.8fr]">
            {/* ABOUT */}

            <div>
              <p
                className="text-xs font-bold uppercase tracking-[0.18em]"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#ffffff"),
                }}
              >
                About us
              </p>

              <h2 className="mt-2 text-3xl font-black text-slate-900">
                {t.name}
              </h2>

              {t.tagline && (
                <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">
                  {t.tagline}
                </p>
              )}

              <div className="mt-6 space-y-3">
                {t.address && (
                  <a
                    href={getGoogleMapsUrl(t.name, t.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex gap-3 rounded-2xl bg-slate-50 p-4 hover:underline"
                  >
                    <MapPin
                      className="mt-0.5 h-5 w-5 shrink-0"
                      style={{
                        color: getReadableTextColor(t.primaryColor, "#f8fafc"),
                      }}
                    />

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Location
                      </p>

                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {t.address}
                      </p>
                    </div>
                  </a>
                )}

                <div className="flex gap-3 rounded-2xl bg-slate-50 p-4">
                  <Clock
                    className="mt-0.5 h-5 w-5 shrink-0"
                    style={{
                      color: getReadableTextColor(t.primaryColor, "#f8fafc"),
                    }}
                  />

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Opening hours
                    </p>

                    <div className="mt-1 text-sm font-medium text-slate-800">
                      <TodayHours
                        businessHours={t.businessHours}
                        variant="light"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* CONTACT */}

            <div className="rounded-3xl bg-slate-950 p-6 text-white">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
                <Info className="h-5 w-5" />
              </div>

              <h3 className="mt-5 text-xl font-bold">Need help?</h3>

              <p className="mt-2 text-sm leading-6 text-white/60">
                Get in touch with {t.name} for orders, table reservations or any
                questions.
              </p>

              <div className="mt-6 space-y-3">
                {t.phone && (
                  <a
                    href={`tel:${normalizePhone(t.phone)}`}
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <Phone className="h-4 w-4" />
                    {normalizePhone(t.phone)}
                  </a>
                )}

                {t.whatsappNumber && (
                  <a
                    href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <span>💬</span>
                    WhatsApp
                  </a>
                )}

                {t.socialLinks?.instagram && (
                  <a
                    href={t.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <Instagram className="h-4 w-4" />
                    Instagram
                  </a>
                )}

                {t.socialLinks?.facebook && (
                  <a
                    href={t.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <Facebook className="h-4 w-4" />
                    Facebook
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          TEMPLATE FOOTER
      ===================================================== */}

      <footer className="border-t border-slate-200 bg-stone-50">
        <div className="mx-auto max-w-6xl px-4 py-8 text-center md:px-6">
          <div className="flex items-center justify-center gap-2">
            {t.logo && (
              <img
                src={t.logo}
                alt=""
                className="h-8 w-8 rounded-full object-cover"
              />
            )}

            <span className="font-bold text-slate-900">{t.name}</span>
          </div>

          <p className="mt-3 text-xs text-slate-400">
            Fresh food. Great taste. Made with ❤️ in India.
          </p>
        </div>
      </footer>
    </>
  );
}
