"use client";

import { formatTimeShort } from "@/lib/business/business-hours";
import { Clock } from "lucide-react";
import { SectionHeading } from "../shared/ui";

/* Check-in and check-out times. */
export default function PoliciesSection({
  stayTimes,
}) {
  return (
    <section
      id="policies"
      className="mx-auto max-w-6xl scroll-mt-40 px-4 py-12 md:px-8"
    >
      <SectionHeading eyebrow="Good to know" title="Policies" />

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          {
            title: "Check-in",
            body: `From ${formatTimeShort(stayTimes.checkIn)}`,
            icon: Clock,
          },
          {
            title: "Check-out",
            body: `Until ${formatTimeShort(stayTimes.checkOut)}`,
            icon: Clock,
          },
        ].map((policy) => (
          <div
            key={policy.title}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <policy.icon className="h-5 w-5 text-slate-400" />
            <p className="mt-3 text-sm font-bold text-slate-900">
              {policy.title}
            </p>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              {policy.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
