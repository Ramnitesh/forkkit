"use client";

import {
  Clock,
  MapPin,
  Phone,
  ChevronDown,
  Bike,
  ShoppingBag,
  Utensils,
  Star,
} from "lucide-react";
import { normalizePhone } from "@/lib/core/phone";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";
import TodayHours from "@/components/slug/common/today-hours";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { getGoogleMapsUrl } from "@/lib/business/navigation";

/* Banner header and the delivery, pickup and table buttons. */
export default function RestaurantHero({
  t,
  isStoreOpenNow,
  handleOrderMode,
}) {
  return (
    <section className="relative">
      {/* BANNER */}

      <div className="relative h-[310px] w-full overflow-hidden sm:h-[370px] md:h-[440px]">
        {t.banner ? (
          <img
            src={t.banner}
            alt={t.name}
            className="h-full w-full object-cover"
            loading="eager"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background: `linear-gradient(135deg, #111827, ${t.primaryColor || "#111827"})`,
            }}
          />
        )}

        {/* OVERLAY */}

        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/80" />

        {/* HEADER */}

        <div className="absolute left-0 right-0 top-0">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-3 py-5 md:px-4">
            <div className="flex items-center gap-3">
              {t.logo && (
                <div className="h-14 w-14 overflow-hidden rounded-2xl border-2 border-white/80 bg-white shadow-xl md:h-16 md:w-16">
                  <img
                    src={t.logo}
                    alt={t.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div className="min-w-0">
                <h1 className="text-xl font-black tracking-tight text-white drop-shadow md:text-3xl">
                  {t.name}
                </h1>

                {t.tagline && (
                  <p className="mt-0.5 max-w-[280px] truncate text-xs text-white/85 md:text-sm">
                    {t.tagline}
                  </p>
                )}
              </div>
            </div>

            {t.phone && (
              <a
                href={`tel:${normalizePhone(t.phone)}`}
                className="hidden items-center gap-2 rounded-full border border-white/20 /15 px-4 py-2 text-sm font-semibold backdrop-blur-md transition sm:flex border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              >
                <Phone className="h-4 w-4" />
                Call
              </a>
            )}
          </div>
        </div>

        {/* HERO CONTENT */}

        <div className="absolute bottom-0 left-0 right-0">
          <div className="mx-auto max-w-7xl px-3 pb-8 md:px-4 md:pb-10">
            <div className="flex flex-wrap items-center gap-2 text-xs text-white">
              {/* RATING */}

              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur-md">
                <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                <span className="font-semibold">4.8</span>
              </span>

              {/* OPEN/CLOSED -> WEEKLY HOURS POPUP */}

              <WeeklyHoursPopup businessHours={t.businessHours}>
                <button
                  type="button"
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold backdrop-blur-md transition-opacity hover:opacity-85 ${isStoreOpenNow ? "opacity-90" : "opacity-15"} border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80`}
                >
                  {isStoreOpenNow ? "Open Now" : "Closed"}

                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </WeeklyHoursPopup>

              {/* HOURS */}

              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur-md">
                <Clock className="h-3.5 w-3.5" />
                <TodayHours businessHours={t.businessHours} />
              </span>
            </div>

            <div className="mt-3 max-w-2xl">
              <h2 className="text-3xl font-black leading-tight text-white drop-shadow-md md:text-5xl">
                {t.name}
              </h2>

              {t.tagline && (
                <p className="mt-2 max-w-xl text-sm text-white/85 md:text-base">
                  {t.tagline}
                </p>
              )}

              {t.address && (
                <a
                  href={getGoogleMapsUrl(t.name, t.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-10 max-w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/20"
                >
                  <MapPin className="h-4 w-4 shrink-0 text-white/80" />
                  Get directions
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* =================================================
          ACTION BUTTONS
      ================================================= */}

      <div className="relative z-10 mx-auto -mt-6 max-w-7xl px-3 md:px-4">
        <div className="grid grid-cols-3 gap-2 rounded-3xl bg-white p-2 shadow-2xl md:gap-3 md:p-3">
          {/* DELIVERY */}

          <button
            type="button"
            onClick={() => handleOrderMode("delivery")}
            className="group flex min-h-[82px] flex-col items-center justify-center rounded-2xl px-2 py-3 transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
            style={{
              backgroundColor: `${t.primaryColor || "#111827"}10`,
              color: getReadableTextColor(
                t.primaryColor || "#111827",
                "#ffffff",
              ),
            }}
          >
            <Bike className="h-6 w-6 transition-transform group-hover:-translate-y-0.5 md:h-7 md:w-7" />

            <span className="mt-1.5 text-xs font-bold md:text-sm">
              Delivery
            </span>

            <span className="mt-0.5 hidden text-[10px] text-slate-500 sm:block">
              Order online
            </span>
          </button>

          {/* PICKUP */}

          <button
            type="button"
            onClick={() => handleOrderMode("pickup")}
            className="group flex min-h-[82px] flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white px-2 py-3 transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
          >
            <ShoppingBag
              className="h-6 w-6 md:h-7 md:w-7"
              style={{
                color: getReadableTextColor(
                  t.primaryColor || "#111827",
                  "#ffffff",
                ),
              }}
            />

            <span className="mt-1.5 text-xs font-bold text-slate-900 md:text-sm">
              Pickup
            </span>

            <span className="mt-0.5 hidden text-[10px] text-slate-500 sm:block">
              Order & collect
            </span>
          </button>

          {/* BOOK TABLE */}

          <button
            type="button"
            onClick={() => handleOrderMode("table")}
            className="group flex min-h-[82px] flex-col items-center justify-center rounded-2xl px-2 py-3 text-white transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]"
            style={{
              background: t.primaryColor || "#111827",
              color: getReadableColor(t.primaryColor || "#111827"),
            }}
          >
            <Utensils className="h-6 w-6 md:h-7 md:w-7" />

            <span className="mt-1.5 text-xs font-bold md:text-sm">
              Book Table
            </span>

            <span
              className="mt-0.5 hidden text-[10px] text-white/70 sm:block"
              style={{
                color: getReadableColor(t.primaryColor || "#111827"),
                opacity: 0.7,
              }}
            >
              Reserve now
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
