"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

import BookingPage from "@/components/slug/pages/booking-page";
import { canUseStorefrontBookings } from "@/lib/business/business-capabilities";
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { getTenantUrl } from "@/lib/business/navigation";

export default function BookingRoute() {
  const params = useParams();
  const slug = params?.slug;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;

    async function load() {
      try {
        const response = await fetch(`/api/tenant/${slug}`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to load store");
        }

        const json = await response.json();

        setData(json);
      } catch (error) {
        console.error("BOOKING PAGE:", error);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [slug]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-neutral-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-neutral-800" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center">
        Store not found.
      </div>
    );
  }

  const template = String(data?.tenant?.template || "restaurant").toLowerCase();

  /*
   * One feature now covers bookings and the resources behind them. Showing a
   * working-looking form for a store without it only produced a 403 on submit.
   */
  const bookingsEnabled = (data?.tenant?.enabledModules || []).includes(
    BOOKINGS_KEY,
  );

  const canBook = canUseStorefrontBookings({ bookingsEnabled });

  if (!canBook) {
    return (
      <div className="grid min-h-screen place-items-center bg-neutral-50 px-4">
        <div className="text-center">
          <div className="text-6xl">📅</div>

          <h1 className="mt-4 text-2xl font-bold">
            Booking not available
          </h1>

          <p className="mt-2 text-muted-foreground">
            {data?.tenant?.name || "This business"} doesn&apos;t take online
            bookings. You can still place an order.
          </p>

          <Link
            href={getTenantUrl(slug, "")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl px-6 py-3 font-bold transition hover:opacity-90 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            ← Back to store
          </Link>
        </div>
      </div>
    );
  }

  return <BookingPage data={data} slug={slug} businessType={template} />;
}
