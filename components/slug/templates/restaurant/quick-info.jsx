"use client";

import { Clock, Bike, Star } from "lucide-react";
import TodayHours from "@/components/slug/common/today-hours";
import { getReadableTextColor } from "@/lib/utils";

/* Hours, menu size, ordering and rating tiles. */
export default function QuickInfo({
  t,
  totalProducts,
}) {
  return (
    <section className="mx-auto max-w-7xl px-3 pt-7 md:px-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div
            className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
            style={{
              backgroundColor: `${t.primaryColor || "#111827"}12`,
              color: getReadableTextColor(
                t.primaryColor || "#111827",
                "#ffffff",
              ),
            }}
          >
            <Clock className="h-4 w-4" />
          </div>

          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Hours
          </p>

          <div className="mt-1 text-sm font-bold text-slate-900">
            <TodayHours businessHours={t.businessHours} variant="light" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div
            className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
            style={{
              backgroundColor: `${t.primaryColor || "#111827"}12`,
              color: getReadableTextColor(
                t.primaryColor || "#111827",
                "#ffffff",
              ),
            }}
          >
            🍽️
          </div>

          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Menu
          </p>

          <p className="mt-1 text-sm font-bold text-slate-900">
            {totalProducts} items
          </p>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div
            className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
            style={{
              backgroundColor: `${t.primaryColor || "#111827"}12`,
              color: getReadableTextColor(
                t.primaryColor || "#111827",
                "#ffffff",
              ),
            }}
          >
            <Bike className="h-4 w-4" />
          </div>

          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Ordering
          </p>

          <p className="mt-1 text-sm font-bold text-slate-900">
            Delivery & Pickup
          </p>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div
            className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
            style={{
              backgroundColor: `${t.primaryColor || "#111827"}12`,
              color: getReadableTextColor(
                t.primaryColor || "#111827",
                "#ffffff",
              ),
            }}
          >
            <Star className="h-4 w-4" />
          </div>

          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Rating
          </p>

          <p className="mt-1 text-sm font-bold text-slate-900">4.8 / 5</p>
        </div>
      </div>
    </section>
  );
}
