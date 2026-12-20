"use client";

import CtaFactsSection from "@/components/slug/common/cta-facts-section";
import { BookingButton } from "../shared/ui";

/* Reserve-your-stay call to action beside "Good to know". */
export default function ContactSection({ slug, t, ent, previewMode }) {
  return (
    <CtaFactsSection
      id="contact"
      t={t}
      title="Reserve your stay"
      text="Prefer to talk it through? Call or message us and we'll help you pick the right room."
      action={
        <BookingButton
          slug={slug}
          t={t}
          ent={ent}
          previewMode={previewMode}
          label="Check availability"
          className="h-14 rounded-2xl px-10 text-base font-extrabold shadow-lg shadow-primary/30 transition hover:-translate-y-0.5 hover:shadow-xl"
        />
      }
    />
  );
}
