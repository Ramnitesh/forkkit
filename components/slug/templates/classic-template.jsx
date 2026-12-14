"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { getTenantUrl } from "@/lib/business/navigation";
import { normalizePhone, whatsappNumber as waNumber } from "@/lib/core/phone";
import { isServiceTemplate, normalizeProductValue } from "@/lib/catalog/product-types";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { getReadableColor } from "@/lib/utils";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { isAlwaysOpenTemplate } from "@/lib/business/business-capabilities";
import { isAccommodationBusiness } from "@/lib/bookings/accommodation";
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { isDayOpenAllDay, isOpenAroundTheClock } from "@/lib/business/business-hours";
import StoreHero from "./classic/store-hero";
import SearchFilters from "./classic/search-filters";
import CategoryNav from "./classic/category-nav";
import RoomSection from "./classic/room-section";
import CategorySections from "./classic/category-sections";
import CartSummary from "./classic/cart-summary";
import StoreFooter from "./classic/store-footer";
import { detectServiceType } from "./classic/classic-helpers";
import { storeNow } from "@/lib/core/store-time.mjs";

export default function ClassicTemplate({
  data,
  slug,
  storefrontMode,
  q,
  setQ,
  activeCat,
  setActiveCat,
  dietFilter,
  setDietFilter,
  items,
  cartCounts,
  quickAdd,
  removeItem,
  updateQty,
  onCheckout,
}) {
  const t = data?.tenant || {};
  const isSalon = isServiceTemplate(t.template);
  const isAccommodation = isAccommodationBusiness(t);
  const hasBookings = Array.isArray(t.enabledModules)
    ? t.enabledModules.includes(BOOKINGS_KEY)
    : false;

  /*
   * Hotels and guest houses keep their rooms in `resources`, not the
   * product catalog. Classic is what free/lapsed tenants render, so it
   * loads the same public resource list the premium hotel template uses.
   */
  const [rooms, setRooms] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(isAccommodation);

  useEffect(() => {
    if (!isAccommodation || !slug) {
      setRooms([]);
      setRoomsLoading(false);

      return undefined;
    }

    let cancelled = false;

    setRoomsLoading(true);

    fetch(`/api/tenant/${encodeURIComponent(slug)}/resources`)
      .then((response) => (response.ok ? response.json() : { resources: [] }))
      .then((result) => {
        if (!cancelled) setRooms(result?.resources || []);
      })
      .catch(() => {
        if (!cancelled) setRooms([]);
      })
      .finally(() => {
        if (!cancelled) setRoomsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAccommodation, slug]);

  const hasSocialLinks = Object.values(t.socialLinks || {}).some(Boolean);

  /*
   * Whether the storefront shows a Veg / Non-Veg or Men / Women label is
   * an industry-level decision (food vs beauty vs retail vs custom), not
   * the hard-coded `isSalon` switch - and the store may rename the two
   * options or hide the label entirely. See lib/storefront/storefront-settings.js.
   */
  const productLabel = resolveProductLabel(t);

  const typeMode = productLabel.enabled ? productLabel.kind : null;

  /*
   * Retail and hotels are effectively open around the clock (online orders and
   * a 24-hour desk), so their "today's hours" chip is hidden by default. An
   * explicitly configured 24-hour schedule is different: show the chip so the
   * customer sees "Open 24 hours" instead of no hours information at all.
   */
  const allDayToday = isDayOpenAllDay(t.businessHours, storeNow());

  const hideHours =
    (isAlwaysOpenTemplate(t.template) ||
      isAlwaysOpenTemplate(t.industry) ||
      isOpenAroundTheClock(t.businessHours)) &&
    !allDayToday;

  /*
   * The page wrapper behind this template is the tenant accent in web mode
   * and a fixed beige otherwise (see app/t/[slug]/page.js), so headings that
   * sit straight on it have to resolve against whichever surface is showing.
   */
  const pageBg =
    storefrontMode === "web" ? t.accentColor || "#fafafa" : "#f4efe5";

  /*
   * Product cards open the detail sheet rather than navigating. The `Link`
   * underneath is kept and only prevented, so middle-click, "open in new tab"
   * and a JavaScript-less load still land on the real product page.
   */
  const { openProduct } = useStorefrontSession();

  const showProduct = (event, product, catIcon) => {
    event.preventDefault();

    openProduct({ productId: product.id, catIcon });
  };

  const filterConfig = typeMode
    ? {
        first: {
          value: productLabel.values[0],
          label: productLabel.labels[0],
        },
        second: {
          value: productLabel.values[1],
          label: productLabel.labels[1],
        },
      }
    : null;

  const catRefs = useRef({});

  const filtered = {};
  const searchTerm = q.trim().toLowerCase();

  /*
   * A hotel or guest house with resource rows shows those rooms in the
   * dedicated section below. Legacy "Rooms"/"Suites" products are then
   * hidden so the same room is not sold twice.
   */
  const hideRoomProducts = isAccommodation && rooms.length > 0;
  const catalogCategories = (data.categories || []).filter(
    (category) =>
      !hideRoomProducts ||
      !/room|suite|stay|accommodation|desk|cabin|studio|bed/i.test(
        category.name || "",
      ),
  );

  catalogCategories.forEach((c) => {
    filtered[c.id] = [];
  });

  data.products.forEach((p) => {
    if (
      searchTerm &&
      !p.name?.toLowerCase().includes(searchTerm) &&
      !p.description?.toLowerCase().includes(searchTerm)
    ) {
      return;
    }

    if (typeMode === "gender" && filterConfig) {
      const serviceType = detectServiceType(p);

      if (
        dietFilter === filterConfig.first.value &&
        serviceType !== filterConfig.first.value &&
        serviceType !== "unisex"
      ) {
        return;
      }

      if (
        dietFilter === filterConfig.second.value &&
        serviceType !== filterConfig.second.value &&
        serviceType !== "unisex"
      ) {
        return;
      }
    } else if (typeMode === "diet" && filterConfig) {
      const diet = normalizeProductValue(p?.diet, productLabel.kind);

      if (
        dietFilter === filterConfig.first.value &&
        diet !== filterConfig.first.value
      ) {
        return;
      }

      if (
        dietFilter === filterConfig.second.value &&
        diet !== filterConfig.second.value
      ) {
        return;
      }
    }

    if (filtered[p.categoryId]) {
      filtered[p.categoryId].push(p);
    }
  });

  const visibleProductCount = Object.values(filtered).reduce(
    (count, products) => count + products.length,
    0,
  );

  const visibleRooms = rooms.filter((room) => {
    if (!searchTerm) return true;

    return `${room.name || ""} ${room.description || ""} ${room.zone || ""}`
      .toLowerCase()
      .includes(searchTerm);
  });

  const visibleItemCount = visibleProductCount + visibleRooms.length;

  // Derive the cart summary from the existing cart state; no duplicate cart state.
  const cartItemCount = (items || []).reduce(
    (total, item) => total + Math.max(0, Number(item.qty) || 0),
    0,
  );
  const cartSubtotal = (items || []).reduce((total, item) => {
    const unitPrice = Number(
      item.discountPrice ??
        item.unitPrice ??
        item.price ??
        item.finalPrice ??
        0,
    );
    return total + unitPrice * Math.max(0, Number(item.qty) || 0);
  }, 0);

  /*
   * Reserve goes to the real booking page when the bookings add-on is
   * active; otherwise the card degrades to a WhatsApp/call enquiry, which
   * is exactly how the premium hotel template behaves on a free plan.
   */
  const getRoomAction = (room) => {
    if (hasBookings) {
      return {
        href: `${getTenantUrl(slug, "/booking")}?resourceId=${encodeURIComponent(
          room.id,
        )}`,
        label: "Book now",
        external: false,
      };
    }

    if (t.whatsappNumber) {
      return {
        href: `https://wa.me/${waNumber(t.whatsappNumber)}?text=${encodeURIComponent(
          `Hi ${t.name}, I'd like to enquire about "${room.name}".`,
        )}`,
        label: "Enquire",
        external: true,
      };
    }

    if (t.phone) {
      return {
        href: `tel:${normalizePhone(t.phone)}`,
        label: "Call to book",
        external: false,
      };
    }

    return {
      href: getTenantUrl(slug, "/booking"),
      label: "View room",
      external: false,
    };
  };

  const scrollToCat = (cid) => {
    setActiveCat(cid);

    if (cid === "all") {
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });

      return;
    }

    setTimeout(() => {
      catRefs.current[cid]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const primaryColor = t.primaryColor || "#334155";
  const readablePrimary = getReadableColor(primaryColor);
  const cartUnitPrice = (item) =>
    Number(
      item.discountPrice ??
        item.unitPrice ??
        item.price ??
        item.finalPrice ??
        0,
    ) || 0;

  return (
    <div className="min-h-screen">
      {/* Store hero */}
      <StoreHero
        t={t}
        primaryColor={primaryColor}
        hideHours={hideHours}
      />

      {/* Search and filters */}
      <SearchFilters
        q={q}
        setQ={setQ}
        activeCat={activeCat}
        setActiveCat={setActiveCat}
        dietFilter={dietFilter}
        setDietFilter={setDietFilter}
        filterConfig={filterConfig}
        typeMode={typeMode}
        isAccommodation={isAccommodation}
        isSalon={isSalon}
        primaryColor={primaryColor}
        readablePrimary={readablePrimary}
        catalogCategories={catalogCategories}
        filtered={filtered}
        visibleItemCount={visibleItemCount}
        scrollToCat={scrollToCat}
      />

      {/* Store content: category navigation, catalogue and cart */}
      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-6 px-3 pb-32 pt-7 sm:px-6 sm:pt-9 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-7 lg:px-10 xl:grid-cols-[230px_minmax(0,1fr)_300px]">
        {/* Desktop category navigation */}
        <CategoryNav
          activeCat={activeCat}
          scrollToCat={scrollToCat}
          dietFilter={dietFilter}
          setDietFilter={setDietFilter}
          filterConfig={filterConfig}
          typeMode={typeMode}
          primaryColor={primaryColor}
          readablePrimary={readablePrimary}
          catalogCategories={catalogCategories}
          filtered={filtered}
          visibleProductCount={visibleProductCount}
          visibleItemCount={visibleItemCount}
        />

        {/* Main catalogue */}
        <main className="min-w-0">
          {searchTerm && visibleItemCount === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center shadow-sm">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100">
                <Search className="h-6 w-6 text-slate-400" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-800">
                {isAccommodation
                  ? `No rooms or products found for “${q.trim()}”`
                  : `No products found for “${q.trim()}”`}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try another search term or clear your search.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4 rounded-xl"
                onClick={() => setQ("")}
              >
                Clear search
              </Button>
            </div>
          )}

          <RoomSection
            isAccommodation={isAccommodation}
            activeCat={activeCat}
            roomsLoading={roomsLoading}
            visibleRooms={visibleRooms}
            getRoomAction={getRoomAction}
            primaryColor={primaryColor}
            readablePrimary={readablePrimary}
          />

          <CategorySections
            slug={slug}
            catalogCategories={catalogCategories}
            filtered={filtered}
            activeCat={activeCat}
            catRefs={catRefs}
            typeMode={typeMode}
            productLabel={productLabel}
            showProduct={showProduct}
            items={items}
            cartCounts={cartCounts}
            quickAdd={quickAdd}
            removeItem={removeItem}
            updateQty={updateQty}
            primaryColor={primaryColor}
            readablePrimary={readablePrimary}
          />
        </main>

        {/* Desktop cart summary */}
        <CartSummary
          items={items}
          cartItemCount={cartItemCount}
          cartSubtotal={cartSubtotal}
          cartUnitPrice={cartUnitPrice}
          onCheckout={onCheckout}
          primaryColor={primaryColor}
          readablePrimary={readablePrimary}
        />
      </div>

      {/* Store information and contact footer */}
      <StoreFooter
        t={t}
        primaryColor={primaryColor}
        hideHours={hideHours}
        hasSocialLinks={hasSocialLinks}
      />

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}
