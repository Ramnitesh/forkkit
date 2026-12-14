"use client";

import { SectionHeading } from "../shared/ui";

/* Every common amenity of the property. */
export default function AmenitiesSection({
  propertyAmenities,
}) {
  return (
    <section
      id="amenities"
      className="mx-auto max-w-6xl scroll-mt-40 px-4 py-12 md:px-8"
    >
      <SectionHeading eyebrow="Facilities" title="Amenities & facilities" />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {propertyAmenities.map((amenity) => (
          <div
            key={amenity.label}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <amenity.icon className="h-5 w-5 text-slate-400" />
            <span className="text-sm font-semibold text-slate-700">
              {amenity.label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
