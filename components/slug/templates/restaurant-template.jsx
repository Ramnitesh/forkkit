"use client";

import { useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import {
  Search,
  Clock,
  MapPin,
  Phone,
  Instagram,
  Facebook,
  Plus,
  Minus,
  ChevronDown,
  Check,
  SquareDot,
  Bike,
  ShoppingBag,
  Utensils,
  Star,
  ArrowRight,
  Info,
} from "lucide-react";

import {
  getDayShifts,
  getDayHoursDetail,
  isDayOpenAllDay,
} from "@/lib/business-hours";
import {
  normalizePhone,
  openExternalUrl,
  whatsappNumber as waNumber,
} from "@/lib/phone";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";
import TodayHours from "@/components/slug/common/today-hours";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { getGoogleMapsUrl } from "@/lib/navigation";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const formatTodayHours = (businessHours) => {
  if (isDayOpenAllDay(businessHours, new Date())) return "Open 24 hours";

  const todayShifts = getDayShifts(businessHours, new Date());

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
   HELPERS
========================================================= */
const getDiscountPercent = (product) => {
  if (!product.discountPrice || !product.price) {
    return null;
  }

  return Math.round(100 - (product.discountPrice / product.price) * 100);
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
    () => getDayHoursDetail(t?.businessHours, new Date()),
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
    const now = new Date();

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

      <section className="relative">
        {/* BANNER */}

        <div className="relative h-[310px] w-full overflow-hidden sm:h-[370px] md:h-[440px]">
          {t.banner ? (
            <img
              src={t.banner}
              alt={t.name}
              className="h-full w-full object-cover"
              loading="eager"
            />
          ) : (
            <div
              className="h-full w-full"
              style={{
                background: `linear-gradient(135deg, #111827, ${t.primaryColor || "#111827"})`,
              }}
            />
          )}

          {/* OVERLAY */}

          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/80" />

          {/* HEADER */}

          <div className="absolute left-0 right-0 top-0">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 md:px-6">
              <div className="flex items-center gap-3">
                {t.logo && (
                  <div className="h-14 w-14 overflow-hidden rounded-2xl border-2 border-white/80 bg-white shadow-xl md:h-16 md:w-16">
                    <img
                      src={t.logo}
                      alt={t.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <div className="min-w-0">
                  <h1 className="text-xl font-black tracking-tight text-white drop-shadow md:text-3xl">
                    {t.name}
                  </h1>

                  {t.tagline && (
                    <p className="mt-0.5 max-w-[280px] truncate text-xs text-white/85 md:text-sm">
                      {t.tagline}
                    </p>
                  )}
                </div>
              </div>

              {t.phone && (
                <a
                  href={`tel:${normalizePhone(t.phone)}`}
                  className="hidden items-center gap-2 rounded-full border border-white/20 /15 px-4 py-2 text-sm font-semibold backdrop-blur-md transition sm:flex border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                >
                  <Phone className="h-4 w-4" />
                  Call
                </a>
              )}
            </div>
          </div>

          {/* HERO CONTENT */}

          <div className="absolute bottom-0 left-0 right-0">
            <div className="mx-auto max-w-6xl px-4 pb-8 md:px-6 md:pb-10">
              <div className="flex flex-wrap items-center gap-2 text-xs text-white">
                {/* RATING */}

                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur-md">
                  <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                  <span className="font-semibold">4.8</span>
                </span>

                {/* OPEN/CLOSED -> WEEKLY HOURS POPUP */}

                <WeeklyHoursPopup businessHours={t.businessHours}>
                  <button
                    type="button"
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold backdrop-blur-md transition-opacity hover:opacity-85 ${ isStoreOpenNow ? "/90" : " /15 } border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${ isStoreOpenNow ? "bg-white" : "bg-white/60" }`}
                    />
                    {isStoreOpenNow ? "Open Now" : "Closed"}

                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </WeeklyHoursPopup>

                {/* HOURS */}

                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 backdrop-blur-md">
                  <Clock className="h-3.5 w-3.5" />
                  <TodayHours businessHours={t.businessHours} />
                </span>
              </div>

              <div className="mt-3 max-w-2xl">
                <h2 className="text-3xl font-black leading-tight text-white drop-shadow-md md:text-5xl">
                  {t.name}
                </h2>

                {t.tagline && (
                  <p className="mt-2 max-w-xl text-sm text-white/85 md:text-base">
                    {t.tagline}
                  </p>
                )}

                {t.address && (
                  <a
                    href={getGoogleMapsUrl(t.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 flex items-start gap-2 text-xs text-white/80 hover:underline md:text-sm"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{t.address}</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* =================================================
            ACTION BUTTONS
        ================================================= */}

        <div className="relative z-10 mx-auto -mt-6 max-w-6xl px-4 md:px-6">
          <div className="grid grid-cols-3 gap-2 rounded-3xl bg-white p-2 shadow-2xl md:gap-3 md:p-3">
            {/* DELIVERY */}

            <button
              type="button"
              onClick={() => handleOrderMode("delivery")}
              className="group flex min-h-[82px] flex-col items-center justify-center rounded-2xl px-2 py-3 transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
              style={{
                backgroundColor: `${t.primaryColor || "#111827"}10`,
                color: getReadableTextColor(
                  t.primaryColor || "#111827",
                  "#ffffff",
                ),
              }}
            >
              <Bike className="h-6 w-6 transition-transform group-hover:-translate-y-0.5 md:h-7 md:w-7" />

              <span className="mt-1.5 text-xs font-bold md:text-sm">
                Delivery
              </span>

              <span className="mt-0.5 hidden text-[10px] text-slate-500 sm:block">
                Order online
              </span>
            </button>

            {/* PICKUP */}

            <button
              type="button"
              onClick={() => handleOrderMode("pickup")}
              className="group flex min-h-[82px] flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white px-2 py-3 transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
            >
              <ShoppingBag
                className="h-6 w-6 md:h-7 md:w-7"
                style={{
                  color: getReadableTextColor(
                    t.primaryColor || "#111827",
                    "#ffffff",
                  ),
                }}
              />

              <span className="mt-1.5 text-xs font-bold text-slate-900 md:text-sm">
                Pickup
              </span>

              <span className="mt-0.5 hidden text-[10px] text-slate-500 sm:block">
                Order & collect
              </span>
            </button>

            {/* BOOK TABLE */}

            <button
              type="button"
              onClick={() => handleOrderMode("table")}
              className="group flex min-h-[82px] flex-col items-center justify-center rounded-2xl px-2 py-3 text-white transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]"
              style={{
                background: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor || "#111827"),
              }}
            >
              <Utensils className="h-6 w-6 md:h-7 md:w-7" />

              <span className="mt-1.5 text-xs font-bold md:text-sm">
                Book Table
              </span>

              <span
                className="mt-0.5 hidden text-[10px] text-white/70 sm:block"
                style={{
                  color: getReadableColor(t.primaryColor || "#111827"),
                  opacity: 0.7,
                }}
              >
                Reserve now
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================
          QUICK INFO
      ===================================================== */}

      <section className="mx-auto max-w-6xl px-4 pt-7 md:px-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div
              className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: `${t.primaryColor || "#111827"}12`,
                color: getReadableTextColor(
                  t.primaryColor || "#111827",
                  "#ffffff",
                ),
              }}
            >
              <Clock className="h-4 w-4" />
            </div>

            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Hours
            </p>

            <div className="mt-1 text-sm font-bold text-slate-900">
              <TodayHours businessHours={t.businessHours} variant="light" />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div
              className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: `${t.primaryColor || "#111827"}12`,
                color: getReadableTextColor(
                  t.primaryColor || "#111827",
                  "#ffffff",
                ),
              }}
            >
              🍽️
            </div>

            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Menu
            </p>

            <p className="mt-1 text-sm font-bold text-slate-900">
              {totalProducts} items
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div
              className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: `${t.primaryColor || "#111827"}12`,
                color: getReadableTextColor(
                  t.primaryColor || "#111827",
                  "#ffffff",
                ),
              }}
            >
              <Bike className="h-4 w-4" />
            </div>

            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Ordering
            </p>

            <p className="mt-1 text-sm font-bold text-slate-900">
              Delivery & Pickup
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div
              className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: `${t.primaryColor || "#111827"}12`,
                color: getReadableTextColor(
                  t.primaryColor || "#111827",
                  "#ffffff",
                ),
              }}
            >
              <Star className="h-4 w-4" />
            </div>

            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Rating
            </p>

            <p className="mt-1 text-sm font-bold text-slate-900">4.8 / 5</p>
          </div>
        </div>
      </section>

      {/* =====================================================
          POPULAR ITEMS
      ===================================================== */}

      {popularProducts.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-10 md:px-6">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <p
                className="text-xs font-bold uppercase tracking-[0.18em]"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#fafaf9"),
                }}
              >
                Customer favourites
              </p>

              <h2 className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">
                Popular right now
              </h2>
            </div>

            <button
              type="button"
              onClick={() =>
                document.getElementById("restaurant-menu")?.scrollIntoView({
                  behavior: "smooth",
                })
              }
              className="hidden items-center gap-1 text-sm font-semibold sm:flex"
              style={{
                color: getReadableTextColor(t.primaryColor, "#fafaf9"),
              }}
            >
              View menu
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularProducts.map((p) => {
              const discountPercent = getDiscountPercent(p);
              const displayDiet = p?.diet || "veg";

              return (
                <PopularProduct
                  key={p.id}
                  product={p}
                  slug={slug}
                  tenant={t}
                  diet={displayDiet}
                  discountPercent={discountPercent}
                  cartCount={cartCounts[p.id] || 0}
                  items={items}
                  quickAdd={quickAdd}
                  removeItem={removeItem}
                  updateQty={updateQty}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================
          MENU
      ===================================================== */}

      <section
        id="restaurant-menu"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-32 pt-12 md:px-6"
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

        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          <Search className="ml-2 h-5 w-5 shrink-0 text-slate-400" />

          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search dishes, drinks, desserts..."
            className="border-0 shadow-none focus-visible:ring-0"
          />
        </div>

        {/* FILTERS */}

        <div className="sticky top-0 z-20 -mx-4 mb-6 border-y border-slate-200 bg-stone-50/95 px-4 py-3 backdrop-blur-md md:-mx-6 md:px-6">
          <div className="flex items-center gap-2">
            {/* MOBILE CATEGORY */}

            <div className="relative min-w-0 flex-1 md:hidden">
              <button
                type="button"
                onClick={() => setMobileCategoryOpen((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold shadow-sm"
                style={{
                  borderColor: mobileCategoryOpen
                    ? getReadableTextColor(t.primaryColor, "#ffffff")
                    : "#e2e8f0",
                }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span>{activeCategory.icon}</span>

                  <span
                    className="truncate"
                    style={{
                      color: getReadableTextColor(t.primaryColor, "#ffffff"),
                    }}
                  >
                    {activeCategory.name}
                  </span>
                </span>

                <ChevronDown
                  className={`h-4 w-4 transition-transform ${ mobileCategoryOpen ? "rotate-180" : "" }`}
                />
              </button>

              <AnimatePresence>
                {mobileCategoryOpen && (
                  <motion.div
                    initial={{
                      opacity: 0,
                      y: -5,
                      scale: 0.98,
                    }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: 1,
                    }}
                    exit={{
                      opacity: 0,
                      y: -5,
                      scale: 0.98,
                    }}
                    className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl"
                  >
                    <CategoryOption
                      active={activeCat === "all"}
                      icon="🍽️"
                      name="All"
                      primaryColor={t.primaryColor}
                      onClick={() => scrollToCat("all")}
                    />

                    {data.categories.map((c) => (
                      <CategoryOption
                        key={c.id}
                        active={activeCat === c.id}
                        icon={c.icon}
                        name={c.name}
                        primaryColor={t.primaryColor}
                        onClick={() => scrollToCat(c.id)}
                      />
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* DESKTOP CATEGORIES */}

            <div className="hidden min-w-0 flex-1 items-center gap-2 overflow-x-auto no-scrollbar md:flex">
              <CategoryPill
                active={activeCat === "all"}
                icon="🍽️"
                name="All"
                primaryColor={t.primaryColor}
                onClick={() => scrollToCat("all")}
              />

              {data.categories.map((c) => (
                <CategoryPill
                  key={c.id}
                  active={activeCat === c.id}
                  icon={c.icon}
                  name={c.name}
                  primaryColor={t.primaryColor}
                  onClick={() => scrollToCat(c.id)}
                />
              ))}
            </div>

            {/* DIET */}

            <div className="shrink-0">
              <div className="relative flex h-9 w-[108px] items-center overflow-hidden rounded-full border border-slate-200 bg-white p-1 shadow-sm">
                <div
                  className="absolute bottom-1 top-1 w-[32px] rounded-full shadow-sm transition-all duration-300"
                  style={{
                    left:
                      dietFilter === "all"
                        ? "4px"
                        : dietFilter === "veg"
                          ? "38px"
                          : "72px",
                    backgroundColor: "#f8fafc",
                  }}
                />

                <button
                  type="button"
                  onClick={() => setDietFilter("all")}
                  className="relative z-10 flex h-full flex-1 items-center justify-center text-[10px] font-bold"
                  style={{
                    color:
                      dietFilter === "all"
                        ? getReadableTextColor(t.primaryColor, "#ffffff")
                        : "#64748b",
                  }}
                >
                  All
                </button>

                <button
                  type="button"
                  onClick={() => setDietFilter("veg")}
                  className="relative z-10 flex h-full flex-1 items-center justify-center"
                  aria-label="Vegetarian"
                >
                  <SquareDot
                    className={`h-5 w-5 stroke-[4] ${ dietFilter === "veg" ? "text-green-500" : "text-green-200" }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setDietFilter("nonveg")}
                  className="relative z-10 flex h-full flex-1 items-center justify-center"
                  aria-label="Non-vegetarian"
                >
                  <SquareDot
                    className={`h-5 w-5 stroke-[4] ${ dietFilter === "nonveg" ? "text-red-500" : "text-red-200" }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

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
          ABOUT RESTAURANT
      ===================================================== */}

      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 md:px-6">
          <div className="grid gap-8 md:grid-cols-[1.2fr_0.8fr]">
            {/* ABOUT */}

            <div>
              <p
                className="text-xs font-bold uppercase tracking-[0.18em]"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#ffffff"),
                }}
              >
                About us
              </p>

              <h2 className="mt-2 text-3xl font-black text-slate-900">
                {t.name}
              </h2>

              {t.tagline && (
                <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">
                  {t.tagline}
                </p>
              )}

              <div className="mt-6 space-y-3">
                {t.address && (
                  <a
                    href={getGoogleMapsUrl(t.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex gap-3 rounded-2xl bg-slate-50 p-4 hover:underline"
                  >
                    <MapPin
                      className="mt-0.5 h-5 w-5 shrink-0"
                      style={{
                        color: getReadableTextColor(t.primaryColor, "#f8fafc"),
                      }}
                    />

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Location
                      </p>

                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {t.address}
                      </p>
                    </div>
                  </a>
                )}

                <div className="flex gap-3 rounded-2xl bg-slate-50 p-4">
                  <Clock
                    className="mt-0.5 h-5 w-5 shrink-0"
                    style={{
                      color: getReadableTextColor(t.primaryColor, "#f8fafc"),
                    }}
                  />

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Opening hours
                    </p>

                    <div className="mt-1 text-sm font-medium text-slate-800">
                      <TodayHours
                        businessHours={t.businessHours}
                        variant="light"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* CONTACT */}

            <div className="rounded-3xl bg-slate-950 p-6 text-white">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
                <Info className="h-5 w-5" />
              </div>

              <h3 className="mt-5 text-xl font-bold">Need help?</h3>

              <p className="mt-2 text-sm leading-6 text-white/60">
                Get in touch with {t.name} for orders, table reservations or any
                questions.
              </p>

              <div className="mt-6 space-y-3">
                {t.phone && (
                  <a
                    href={`tel:${normalizePhone(t.phone)}`}
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <Phone className="h-4 w-4" />
                    {normalizePhone(t.phone)}
                  </a>
                )}

                {t.whatsappNumber && (
                  <a
                    href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <span>💬</span>
                    WhatsApp
                  </a>
                )}

                {t.socialLinks?.instagram && (
                  <a
                    href={t.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <Instagram className="h-4 w-4" />
                    Instagram
                  </a>
                )}

                {t.socialLinks?.facebook && (
                  <a
                    href={t.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <Facebook className="h-4 w-4" />
                    Facebook
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          TEMPLATE FOOTER
      ===================================================== */}

      <footer className="border-t border-slate-200 bg-stone-50">
        <div className="mx-auto max-w-6xl px-4 py-8 text-center md:px-6">
          <div className="flex items-center justify-center gap-2">
            {t.logo && (
              <img
                src={t.logo}
                alt=""
                className="h-8 w-8 rounded-full object-cover"
              />
            )}

            <span className="font-bold text-slate-900">{t.name}</span>
          </div>

          <p className="mt-3 text-xs text-slate-400">
            Fresh food. Great taste. Made with ❤️ in India.
          </p>
        </div>
      </footer>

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

/* =========================================================
   CATEGORY OPTION
========================================================= */

function CategoryOption({ active, icon, name, primaryColor, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm transition ${ active ? "font-semibold" : " } bg-primary text-primary-foreground hover:bg-primary/90`}
      style={
        active
          ? {
              backgroundColor: `${primaryColor}12`,
              color: getReadableTextColor(primaryColor, "#ffffff"),
            }
          : {}
      }
    >
      <span className="flex items-center gap-3">
        <span className="text-lg">{icon}</span>
        <span>{name}</span>
      </span>

      {active && (
        <Check
          className="h-4 w-4"
          style={{
            color: getReadableTextColor(primaryColor, "#ffffff"),
          }}
        />
      )}
    </button>
  );
}

/* =========================================================
   CATEGORY PILL
========================================================= */

function CategoryPill({ active, icon, name, primaryColor, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition ${
        active
          ? "shadow-md"
          : "border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }`}
      style={
        active
          ? {
              backgroundColor: primaryColor,
              color: getReadableColor(primaryColor),
            }
          : {}
      }
    >
      <span className="mr-1">{icon}</span>
      {name}
    </button>
  );
}

/* =========================================================
   POPULAR PRODUCT
========================================================= */

function PopularProduct({
  product,
  slug,
  tenant,
  diet,
  discountPercent,
  cartCount,
  items,
  quickAdd,
  removeItem,
  updateQty,
}) {
  return (
    <Card className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <div className="flex gap-3 p-3">
        <Link
          href={getProductUrl(slug, product.id)}
          className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-100"
        >
          {product.images?.[0] ? (
            <img
              src={product.images[0]}
              alt={product.name}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-3xl">
              🍽️
            </div>
          )}

          <span className="absolute left-2 top-2 rounded-lg bg-white/90 px-1 py-1 shadow-sm">
            <SquareDot
              className={`h-4 w-4 stroke-[4] ${ diet === "nonveg" ? "text-red-500" : "text-green-500" }`}
            />
          </span>
        </Link>

        <div className="min-w-0 flex-1 py-1">
          <Link
            href={getProductUrl(slug, product.id)}
            className="line-clamp-2 text-sm font-bold text-slate-900 hover:underline"
          >
            {product.name}
          </Link>

          <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
            {product.description}
          </p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <div>
              <span className="text-sm font-black text-slate-900">
                {inr(product.discountPrice || product.price)}
              </span>

              {product.discountPrice && discountPercent && (
                <span className="ml-2 text-[9px] font-bold text-emerald-600">
                  {discountPercent}% OFF
                </span>
              )}
            </div>

            <ProductAction
              product={product}
              tenant={tenant}
              slug={slug}
              cartCount={cartCount}
              items={items}
              quickAdd={quickAdd}
              removeItem={removeItem}
              updateQty={updateQty}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}

/* =========================================================
   PRODUCT CARD
========================================================= */

function RestaurantProductCard({
  product,
  category,
  slug,
  tenant,
  index,
  cartCount,
  items,
  quickAdd,
  removeItem,
  updateQty,
}) {
  const discountPercent = getDiscountPercent(product);
  const diet = product?.diet || "veg";

  const needsCustomization =
    product.variants?.length || product.addons?.length || product.isEggOption;

  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 12,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        delay: Math.min(index * 0.025, 0.2),
      }}
    >
      <Card
        className={`group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-all duration-300 ${ !product.available ? "opacity-70" : "hover:-translate-y-1 hover:shadow-xl" }`}
      >
        <div className="grid grid-cols-[125px_minmax(0,1fr)] gap-3 p-3">
          {/* IMAGE */}

          <Link
            href={getProductUrl(slug, product.id, category.icon)}
            className="relative h-[125px] w-[125px] overflow-hidden rounded-2xl bg-slate-100"
          >
            {product.images?.[0] ? (
              <img
                loading="lazy"
                src={product.images[0]}
                alt={product.name}
                className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${ !product.available ? "grayscale" : "" }`}
                onError={(e) => {
                  e.currentTarget.style.display = "none";

                  const fallback = e.currentTarget.parentElement?.querySelector(
                    ".restaurant-image-fallback",
                  );

                  if (fallback) {
                    fallback.classList.remove("hidden");

                    fallback.classList.add("flex");
                  }
                }}
              />
            ) : null}

            <div
              className={`restaurant-image-fallback absolute inset-0 items-center justify-center bg-slate-100 text-4xl ${ product.images?.[0] ? "hidden" : "flex" }`}
            >
              {category.icon}
            </div>

            {/* DIET */}

            <span className="absolute left-2 top-2 rounded-lg bg-white/95 p-1 shadow-sm">
              <SquareDot
                className={`h-4 w-4 stroke-[4] ${ diet === "nonveg" ? "text-red-500" : "text-green-500" }`}
              />
            </span>

            {/* BADGE */}

            {product.badges && product.available && (
              <span className="absolute bottom-2 left-2 max-w-[90px] truncate rounded-full bg-black/75 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-white">
                {product.badges}
              </span>
            )}

            {!product.available && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                <span className="rounded-full bg-white px-3 py-1.5 text-[9px] font-bold uppercase tracking-wide text-slate-800">
                  Unavailable
                </span>
              </div>
            )}
          </Link>

          {/* DETAILS */}

          <div className="flex min-w-0 flex-col justify-between py-1">
            <div>
              {product.available ? (
                <Link
                  href={getProductUrl(slug, product.id, category.icon)}
                  className="line-clamp-2 text-[15px] font-bold leading-5 text-slate-900 hover:underline"
                >
                  {product.name}
                </Link>
              ) : (
                <span className="line-clamp-2 text-[15px] font-bold leading-5 text-slate-500">
                  {product.name}
                </span>
              )}

              {product.description && (
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                  {product.description}
                </p>
              )}
            </div>

            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-black text-slate-900">
                  {inr(product.discountPrice || product.price)}
                </div>

                {product.discountPrice && discountPercent && (
                  <div className="mt-1 text-[9px] font-bold uppercase tracking-wide text-emerald-600">
                    {discountPercent}% OFF
                  </div>
                )}
              </div>

              {!product.available ? (
                <Button
                  disabled
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 rounded-lg text-[11px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                >
                  Unavailable
                </Button>
              ) : needsCustomization ? (
                <Link href={getProductUrl(slug, product.id, category.icon)}>
                  <Button
                    size="sm"
                    className="h-8 shrink-0 rounded-lg px-3 text-[11px] font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

                  >
                    Customize
                  </Button>
                </Link>
              ) : (
                <ProductAction
                  product={product}
                  tenant={tenant}
                  slug={slug}
                  cartCount={cartCount}
                  items={items}
                  quickAdd={quickAdd}
                  removeItem={removeItem}
                  updateQty={updateQty}
                />
              )}
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

/* =========================================================
   PRODUCT ACTION
========================================================= */

function ProductAction({
  product,
  tenant,
  cartCount,
  items,
  quickAdd,
  removeItem,
  updateQty,
}) {
  if (cartCount > 0) {
    return (
      <div
        className="flex h-8 shrink-0 overflow-hidden rounded-lg border"
        style={{
          borderColor: getReadableTextColor(tenant.primaryColor, "#ffffff"),
        }}
      >
        <button
          type="button"
          onClick={() => {
            const item = items.find(
              (i) => i.productId === product.id && !i.variantLabel,
            );

            if (!item) return;

            if (item.qty > 1) {
              updateQty(item.lineId, item.qty - 1);
            } else {
              removeItem(item.lineId);
            }
          }}
          className="flex w-8 items-center justify-center hover:bg-slate-100"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="flex min-w-8 items-center justify-center text-xs font-bold">
          {cartCount}
        </span>

        <button
          type="button"
          onClick={() => quickAdd(product)}
          className="flex w-8 items-center justify-center text-white"
          style={{
            backgroundColor: tenant.primaryColor,
            color: getReadableColor(tenant.primaryColor),
          }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <Button
      size="sm"
      className="h-8 shrink-0 rounded-lg px-3 text-[11px] font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      onClick={() => quickAdd(product)}
      style={{
        backgroundColor: tenant.primaryColor,
        color: getReadableColor(tenant.primaryColor || "#111827"),
      }}
    >
      <Plus className="mr-1 h-3.5 w-3.5" />
      Add
    </Button>
  );
}

/* =========================================================
   PRODUCT URL
========================================================= */

function getProductUrl(slug, productId, icon) {
  const query = icon ? `?cat=${encodeURIComponent(icon)}` : "";

  return `/t/${slug}/product/${productId}${query}`;
}
