"use client";

import { Button } from "@/components/ui/button";
import { ChevronRight, MapPin } from "lucide-react";
import { SectionHeading } from "../shared/ui";

/* Address, directions and map. */
export default function LocationSection({
  t,
  mapsUrl,
}) {
  return (
    <section
      id="location"
      className="scroll-mt-40 border-y border-slate-200 bg-white py-12"
    >
      <div className="mx-auto max-w-7xl px-3 md:px-4">
        <SectionHeading eyebrow="Find us" title="Location & directions" />

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            {t.address ? (
              <>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-2 text-sm leading-7 text-slate-600 hover:underline"
                >
                  <MapPin className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                  {t.address}
                </a>

                {mapsUrl && (
                  <Button
                    asChild
                    variant="outline"
                    className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Get directions
                      <ChevronRight className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500">
                Address is being added. Ask us on WhatsApp for directions.
              </p>
            )}
          </div>

          {mapsUrl ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <iframe
                title={`Map to ${t.name}`}
                src={`${mapsUrl}&output=embed`}
                className="h-56 w-full"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          ) : (
            <div className="grid h-56 place-items-center rounded-2xl border border-dashed border-slate-300 text-sm text-slate-400">
              Map coming soon
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
