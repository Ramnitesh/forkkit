"use client";

import { BookingButton, ContactCard } from "../shared/ui";

/* Booking button and contact card. */
export default function ContactSection({
  slug,
  t,
  ent,
  previewMode,
}) {
  return (
    <section
      id="contact"
      className="scroll-mt-40 border-t border-slate-200 bg-white py-14"
    >
      <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-2 md:px-8">
        <div className="flex flex-col justify-center">
          <h2 className="text-2xl font-black text-slate-900 md:text-3xl">
            Reserve your stay
          </h2>

          <p className="mt-2 text-sm leading-7 text-slate-500">
            Prefer to talk it through? Call or message us and we&apos;ll help
            you pick the right room.
          </p>

          <div className="mt-5">
            <BookingButton
              slug={slug}
              t={t}
              ent={ent}
              previewMode={previewMode}
              label="Check availability"
            />
          </div>
        </div>

        <ContactCard t={t} />
      </div>
    </section>
  );
}
