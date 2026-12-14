"use client";

import { Lightbulb } from "lucide-react";
import { getFeatureGuide } from "./feature-utils";

export function DetailsValue({ detailsFeature }) {
  return (
    <div className="mb-4 space-y-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
        Start here · Understand the value
      </p>
      <section className="rounded-2xl border border-primary/10 bg-primary/5/70 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Lightbulb className="h-4 w-4 text-primary" />
          The business result
        </h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          {getFeatureGuide(detailsFeature).helps}
        </p>
      </section>
      <section className="rounded-2xl border p-4">
        <h3 className="text-sm font-bold">
          Is this right for my business?
        </h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          {getFeatureGuide(detailsFeature).bestFor}
        </p>
      </section>
    </div>
  );
}
