"use client";

import StoreFooter from "@/components/slug/common/store-footer";
import VisitCards from "@/components/slug/common/visit-cards";
import { getTenantUrl } from "@/lib/business/navigation";
import { canUseStorefrontBookings } from "@/lib/business/business-capabilities";
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { BUSINESS_CONFIGS } from "../business/configs";

/*
 * The bottom of the restaurant page: the booking call to action beside "Good
 * to know" (what it offers, from its own settings), then the shared footer.
 */
export default function RestaurantFooter({ t, slug }) {
  const bookingsEnabled =
    Array.isArray(t.enabledModules) && t.enabledModules.includes(BOOKINGS_KEY);
  const canBook = canUseStorefrontBookings({ bookingsEnabled });

  return (
    <>
      <VisitCards
        t={t}
        config={BUSINESS_CONFIGS.restaurant}
        canBook={canBook}
        tenantUrl={(path) => getTenantUrl(slug, path)}
      />

      <StoreFooter t={t} flush />
    </>
  );
}
