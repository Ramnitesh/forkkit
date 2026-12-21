"use client";

import { Check, MapPin } from "lucide-react";
import { Rating } from "../shared/ui";

/* Name, rating, address and the first few amenities. */
export default function PropertyInfo({
  t,
  propertyRating,
  mapsUrl,
  propertyAmenities,
}) {
  return (
    <section className="mx-auto max-w-7xl px-3 py-4 md:px-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black text-slate-900 md:text-3xl">
          {t.name}
        </h1>

        {propertyRating && <Rating value={propertyRating} />}
      </div>

      {t.address && (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-input bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground transition hover:bg-secondary/80"
        >
          <MapPin className="h-4 w-4 shrink-0" />
          Get directions
        </a>
      )}

      {t.tagline && (
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
          {t.tagline}
        </p>
      )}

      {propertyAmenities.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {propertyAmenities.slice(0, 5).map((amenity) => (
            <span
              key={amenity.label}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
            >
              <Check className="h-3.5 w-3.5" />
              {amenity.label}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
