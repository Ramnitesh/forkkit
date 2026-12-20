"use client";

/* Booking banner, location, rating and footer (the cards are shared). */

import VisitCards from "@/components/slug/common/visit-cards";
import StoreFooter from "@/components/slug/common/store-footer";

export function BusinessVisit({
  t,
  config,
  canBook,
  hasSocialLinks,
  tenantUrl,
}) {
  return (
    <>
      <VisitCards
        t={t}
        config={config}
        canBook={canBook}
        tenantUrl={tenantUrl}
      />
      {/* =====================================================
          FOOTER
      ===================================================== */}
      <StoreFooter t={t} flush />
    </>
  );
}
