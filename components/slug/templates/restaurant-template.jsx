"use client";

import { useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { getDayShifts, getDayHoursDetail, isDayOpenAllDay } from "@/lib/business/business-hours";
import { openExternalUrl, whatsappNumber as waNumber } from "@/lib/core/phone";
import { getReadableTextColor } from "@/lib/utils";
import RestaurantHero from "./restaurant/restaurant-hero";
import QuickInfo from "./restaurant/quick-info";
import PopularSection from "./restaurant/popular-section";
import MenuFilters from "./restaurant/menu-filters";
import RestaurantProductCard from "./restaurant/product-card";
import RestaurantFooter from "./restaurant/restaurant-footer";
import { storeNow } from "@/lib/core/store-time.mjs";

const formatTodayHours = (businessHours) => {
  if (isDayOpenAllDay(businessHours, storeNow())) return "Open 24 hours";

  const todayShifts = getDayShifts(businessHours, storeNow());

  if (!todayShifts.length) return "Closed today";

  return todayShifts
    .map((shift) => `${shift.open} - ${shift.close}`)
    .join(" · ");
};

const toMinutesSafe = (time) => {
  const [hours, minutes] = String(time || "")
    .split(":")
    .map(Number);

  return (hours || 0) * 60 + (minutes || 0);
};

/* =========================================================
   RESTAURANT TEMPLATE
========================================================= */

export default function RestaurantTemplate({
  data,
  slug,
  q,
  setQ,
  activeCat,
  setActiveCat,
  dietFilter,
  setDietFilter,
  filtered,
  items,
  cartCounts,
  quickAdd,
  removeItem,
  updateQty,
  mobileCategoryOpen,
  setMobileCategoryOpen,
  catRefs,
  scrollToCat,
}) {
  const t = data?.tenant;

  /* =======================================================
     ACTIVE CATEGORY
  ======================================================= */

  const activeCategory =
    activeCat === "all"
      ? {
          id: "all",
          name: "All",
          icon: "🍽️",
        }
      : data.categories.find((c) => c.id === activeCat) || {
          id: "all",
          name: "All",
          icon: "🍽️",
        };

  /* =======================================================
     TOTAL PRODUCTS
  ======================================================= */

  const totalProducts = useMemo(() => {
    return data.products?.length || 0;
  }, [data.products]);

  /* =======================================================
     POPULAR PRODUCTS
  ======================================================= */

  const popularProducts = useMemo(() => {
    const products = data.products || [];

    return products
      .filter((p) => p.available !== false)
      .filter((p) => p.badges)
      .slice(0, 6);
  }, [data.products]);

  /* =======================================================
     OPENING HOURS
  ======================================================= */

  /*
   * Today's color-coded segments (shifts, break, second shift) reused at
   * the three hours display spots below.
   */
  const todayDetail = useMemo(
    () => getDayHoursDetail(t?.businessHours, storeNow()),
    [t?.businessHours],
  );

  const openingHours = t?.businessHours
    ? formatTodayHours(t.businessHours)
    : "Opening hours unavailable";

  /*
   * Open/closed right now, across every shift of today (main shift split
   * around breaks plus an optional second shift).
   */
  const isStoreOpenNow = useMemo(() => {
    const now = storeNow();

    if (isDayOpenAllDay(t?.businessHours, now)) return true;

    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    return getDayShifts(t?.businessHours, now).some(
      (shift) =>
        currentMinutes >= toMinutesSafe(shift.open) &&
        currentMinutes < toMinutesSafe(shift.close),
    );
  }, [t?.businessHours]);

  /* =======================================================
     RESTAURANT ACTION
  ======================================================= */

  const handleOrderMode = (mode) => {
    /*
      Delivery / Pickup / Table Booking can later be connected
      to dedicated flows.

      For now:
      - Delivery -> scrolls to menu
      - Pickup -> scrolls to menu
      - Table -> WhatsApp if available
    */

    if (mode === "table" && t.whatsappNumber) {
      const message = encodeURIComponent(
        `Hi ${t.name}, I would like to book a table.`,
      );

      openExternalUrl(
        `https://wa.me/${waNumber(t.whatsappNumber)}?text=${message}`,
      );

      return;
    }

    document.getElementById("restaurant-menu")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  return (
    <main
      className="min-h-screen overflow-x-hidden bg-stone-50"
      style={{
        "--restaurant-primary": t.primaryColor || "#111827",
      }}
    >
      {/* =====================================================
          HERO / RESTAURANT HEADER
      ===================================================== */}

      <RestaurantHero
        t={t}
        isStoreOpenNow={isStoreOpenNow}
        handleOrderMode={handleOrderMode}
      />

      {/* =====================================================
          QUICK INFO
      ===================================================== */}

      <QuickInfo
        t={t}
        totalProducts={totalProducts}
      />

      {/* =====================================================
          POPULAR ITEMS
      ===================================================== */}

      <PopularSection
        slug={slug}
        t={t}
        popularProducts={popularProducts}
        cartCounts={cartCounts}
        items={items}
        quickAdd={quickAdd}
        removeItem={removeItem}
        updateQty={updateQty}
      />

      {/* =====================================================
          MENU
      ===================================================== */}

      <section
        id="restaurant-menu"
        className="mx-auto max-w-7xl scroll-mt-24 px-3 pb-32 pt-12 md:px-4"
      >
        {/* MENU HEADER */}

        <div className="mb-6">
          <p
            className="text-xs font-bold uppercase tracking-[0.18em]"
            style={{
              color: getReadableTextColor(t.primaryColor, "#fafaf9"),
            }}
          >
            Explore our menu
          </p>

          <h2 className="mt-1 text-3xl font-black tracking-tight text-slate-900 md:text-4xl">
            What would you like?
          </h2>
        </div>

        {/* SEARCH */}

        <div
          className="mb-5 flex items-center gap-2 rounded-2xl border border-slate-200 p-2 shadow-sm"
          style={{ backgroundColor: t.accentColor || t.primaryColor }}
        >
          <div className="flex min-w-0 flex-1 items-center rounded-xl bg-white">
            <Search className="ml-3 h-5 w-5 shrink-0 text-slate-400" />

            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search dishes, drinks, desserts..."
              className="border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
          </div>
        </div>

        {/* FILTERS */}
        <MenuFilters
          t={t}
          categories={data.categories}
          activeCat={activeCat}
          activeCategory={activeCategory}
          dietFilter={dietFilter}
          setDietFilter={setDietFilter}
          mobileCategoryOpen={mobileCategoryOpen}
          setMobileCategoryOpen={setMobileCategoryOpen}
          scrollToCat={scrollToCat}
        />

        {/* =================================================
            CATEGORY PRODUCTS
        ================================================= */}

        {data.categories.map((c) => {
          if (activeCat !== "all" && activeCat !== c.id) {
            return null;
          }

          const products = filtered[c.id] || [];

          if (!products.length) {
            return null;
          }

          return (
            <section
              key={c.id}
              ref={(el) => {
                catRefs.current[c.id] = el;
              }}
              className="mb-12 scroll-mt-24"
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-2xl font-black text-slate-900">
                    <span>{c.icon}</span>
                    {c.name}
                  </h3>

                  <p className="mt-1 text-xs text-slate-400">
                    {products.length} item
                    {products.length !== 1 ? "s" : ""}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <AnimatePresence>
                  {products.map((p, index) => (
                    <RestaurantProductCard
                      key={p.id}
                      product={p}
                      category={c}
                      slug={slug}
                      tenant={t}
                      index={index}
                      cartCount={cartCounts[p.id] || 0}
                      items={items}
                      quickAdd={quickAdd}
                      removeItem={removeItem}
                      updateQty={updateQty}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </section>
          );
        })}

        {/* NO RESULTS */}

        {!data.categories.some((c) => (filtered[c.id] || []).length > 0) && (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-2xl">
              🔎
            </div>

            <h3 className="mt-4 text-lg font-bold text-slate-900">
              No dishes found
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Try another search or change the filters.
            </p>

            <Button
              className="mt-5 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              variant="outline"
              onClick={() => {
                setQ("");
                setDietFilter("all");
                setActiveCat("all");
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </section>

      {/* =====================================================
          RESTAURANT FOOTER
      ===================================================== */}

      <RestaurantFooter t={t} slug={slug} />

      {/* =====================================================
          STYLES
      ===================================================== */}

      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }

        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </main>
  );
}
