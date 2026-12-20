"use client";

/*
 * What closes a restaurant / cafe / salon page above the footer: the booking
 * call to action beside "Good to know". When bookings are off it is just
 * "Good to know". Address, phone, directions and the Google rating live in
 * the shared footer.
 */

import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { getReadableColor } from "@/lib/utils";
import CtaFactsSection from "@/components/slug/common/cta-facts-section";

export default function VisitCards({ t, config, canBook, tenantUrl }) {
  return (
    <CtaFactsSection
      t={t}
      title={canBook ? config.bookingLabel : undefined}
      text={canBook ? config.bookingText : undefined}
      action={
        canBook ? (
          <Link
            href={tenantUrl(config.secondaryPath)}
            className="inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl px-10 text-base font-extrabold shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
            style={{
              backgroundColor: t.primaryColor || "#111827",
              color: getReadableColor(t.primaryColor || "#111827"),
              boxShadow: `0 10px 24px -8px ${t.primaryColor || "#111827"}99`,
            }}
          >
            <CalendarDays className="h-5 w-5" />
            {config.secondaryAction}
          </Link>
        ) : undefined
      }
    />
  );
}
