"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import IndociaFooter from "@/components/slug/indocia-footer";
import {
  Search,
  Clock,
  MapPin,
  Phone,
  Instagram,
  Plus,
  Facebook,
  Minus,
  MessageCircleMore,
  BedDouble,
  Users,
  ShoppingBag,
  ChevronRight,
} from "lucide-react";
import { getGoogleMapsUrl, getTenantUrl } from "@/lib/navigation";
import { productRef } from "@/lib/product-slug";
import { normalizePhone, whatsappNumber as waNumber } from "@/lib/phone";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { isServiceTemplate, normalizeProductValue } from "@/lib/product-types";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { badgeList } from "@/lib/badges";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";
import TodayHours from "@/components/slug/common/today-hours";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { isAlwaysOpenTemplate } from "@/lib/business-capabilities";
import { isAccommodationBusiness } from "@/lib/accommodation";
import { BOOKINGS_KEY } from "@/lib/modules";
import { isDayOpenAllDay, isOpenAroundTheClock } from "@/lib/business-hours";

const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

const detectServiceType = (product) => {
  if (["men", "women", "unisex"].includes(product?.diet?.toLowerCase())) {
    return product.diet.toLowerCase();
  }

  if (product.serviceType) {
    return product.serviceType.toLowerCase();
  }

  const text =
    `${product.name || ""} ${product.description || ""}`.toLowerCase();

  if (/\bmen\b|\bmen's\b|\bmens\b|\bgents\b|\bmale\b/.test(text)) {
    return "men";
  }

  if (/\bwomen\b|\bwomen's\b|\bwomens\b|\bladies\b|\bfemale\b/.test(text)) {
    return "women";
  }

  return "unisex";
};

const getDiscountPercent = (product) => {
  if (!product.discountPrice || !product.price) return null;

  return Math.round(100 - (product.discountPrice / product.price) * 100);
};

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
   * options or hide the label entirely. See lib/storefront-settings.js.
   */
  const productLabel = resolveProductLabel(t);

  const typeMode = productLabel.enabled ? productLabel.kind : null;

  /*
   * Retail and hotels are effectively open around the clock (online orders and
   * a 24-hour desk), so their "today's hours" chip is hidden by default. An
   * explicitly configured 24-hour schedule is different: show the chip so the
   * customer sees "Open 24 hours" instead of no hours information at all.
   */
  const allDayToday = isDayOpenAllDay(t.businessHours, new Date());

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
      <section
        className="relative isolate overflow-hidden bg-slate-950 text-white"
        style={{
          backgroundImage: t.banner
            ? `url(${t.banner})`
            : `linear-gradient(135deg, ${primaryColor}, #0f172a)`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="absolute inset-0 bg-slate-950/55" />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/25 via-slate-950/35 to-slate-950/85" />
        <div className="absolute inset-x-0 top-0 h-px bg-white/20" />

        <div className="relative mx-auto flex min-h-[330px] max-w-[1500px] flex-col items-center justify-end px-4 py-12 text-center sm:min-h-[390px] sm:px-8 sm:py-16 lg:min-h-[430px]">
          <div className="flex w-full max-w-4xl flex-col items-center">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.28em] text-white/70 sm:text-xs">
              Welcome to
            </p>
            <h1 className="max-w-full text-3xl font-black leading-[1.08] tracking-tight drop-shadow sm:text-4xl lg:text-5xl">
              {t.name || "Our Store"}
            </h1>
            {t.tagline && (
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80 sm:mt-4 sm:text-base sm:leading-7">
                {t.tagline}
              </p>
            )}

            {(t.phone || t.address || !hideHours) && (
              <div className="mt-7 flex w-full max-w-3xl flex-wrap items-center justify-center gap-2 border-t border-white/20 pt-5 sm:mt-8 sm:gap-3 sm:pt-6">
                {!hideHours && (
                  <WeeklyHoursPopup businessHours={t.businessHours}>
                    <button
                      type="button"
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition hover:border-white/40 hover:bg-white/20 sm:min-h-11 sm:px-5"
                    >
                      <Clock className="h-4 w-4 shrink-0 text-white/80" />
                      Work Hours
                    </button>
                  </WeeklyHoursPopup>
                )}
                {t.phone && (
                  <a
                    href={`tel:${normalizePhone(t.phone)}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/20 sm:min-h-11 sm:px-5"
                  >
                    <Phone className="h-4 w-4 text-white/80" />
                    Call store
                  </a>
                )}
                {t.address && (
                  <a
                    href={getGoogleMapsUrl(t.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 max-w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/20 sm:min-h-11 sm:px-5"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-white/80" />
                    Get directions
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Search and filters */}
      <div className="relative z-20 mx-auto -mt-5 max-w-[1500px] px-3 sm:-mt-7 sm:px-6 lg:px-10">
        <Card className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_18px_55px_-28px_rgba(15,23,42,0.45)] sm:rounded-3xl sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 transition focus-within:border-slate-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-slate-100 sm:rounded-2xl">
              <Search className="h-5 w-5 shrink-0 text-slate-400" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActiveCat("all");
                }}
                placeholder={
                  isAccommodation
                    ? "Search rooms, services and products..."
                    : "Search products and services..."
                }
                className="h-12 border-0 bg-transparent text-sm text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:ring-0 sm:h-14 sm:text-base"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-200"
                >
                  Clear
                </button>
              )}
            </div>

            {filterConfig && (
              <div className="flex flex-col gap-2 lg:min-w-[280px]">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  {typeMode === "diet" ? "Choose preference" : "Choose service"}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDietFilter("all")}
                    aria-pressed={dietFilter === "all"}
                    className={`rounded-full border px-4 py-2.5 text-xs font-bold transition ${
                      dietFilter === "all"
                        ? "border-transparent shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                    style={
                      dietFilter === "all"
                        ? {
                            backgroundColor: primaryColor,
                            color: readablePrimary,
                          }
                        : undefined
                    }
                  >
                    All
                  </button>
                  {[filterConfig.first, filterConfig.second].map((option) => {
                    const selected = dietFilter === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setDietFilter(option.value)}
                        aria-pressed={selected}
                        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2.5 text-xs font-bold transition ${
                          selected
                            ? "border-transparent shadow-sm"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                        style={
                          selected
                            ? {
                                backgroundColor: primaryColor,
                                color: readablePrimary,
                              }
                            : undefined
                        }
                      >
                        {typeMode === "diet" && (
                          <DietSymbol
                            diet={option.value}
                            title={option.label}
                          />
                        )}
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Mobile category scroller */}
          <div className="mt-4 border-t border-slate-100 pt-4 lg:hidden">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Explore categories
              </span>
              <span className="text-[11px] text-slate-400">
                {visibleItemCount} items
              </span>
            </div>
            <div className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
              <button
                type="button"
                onClick={() => scrollToCat("all")}
                aria-pressed={activeCat === "all"}
                className={`shrink-0 snap-start rounded-full px-4 py-2.5 text-xs font-bold transition ${
                  activeCat === "all"
                    ? "shadow-sm"
                    : "bg-slate-100 text-slate-600"
                }`}
                style={
                  activeCat === "all"
                    ? { backgroundColor: primaryColor, color: readablePrimary }
                    : undefined
                }
              >
                {isAccommodation ? "🛏️" : isSalon ? "✂️" : "✦"} All items
              </button>
              {catalogCategories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => scrollToCat(category.id)}
                  aria-pressed={activeCat === category.id}
                  className={`shrink-0 snap-start rounded-full px-4 py-2.5 text-xs font-bold transition ${
                    activeCat === category.id
                      ? "shadow-sm"
                      : "bg-slate-100 text-slate-600"
                  }`}
                  style={
                    activeCat === category.id
                      ? {
                          backgroundColor: primaryColor,
                          color: readablePrimary,
                        }
                      : undefined
                  }
                >
                  {category.icon} {category.name}
                  <span className="ml-1 opacity-70">
                    {filtered[category.id]?.length || 0}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Store content: category navigation, catalogue and cart */}
      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-6 px-3 pb-32 pt-7 sm:px-6 sm:pt-9 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-7 lg:px-10 xl:grid-cols-[230px_minmax(0,1fr)_300px]">
        {/* Desktop category navigation */}
        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
            <div className="px-3 pb-3 pt-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-slate-400">
                Browse
              </p>
              <h2 className="mt-1 text-base font-extrabold text-slate-900">
                Our collection
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {visibleItemCount} items available
              </p>
            </div>
            <button
              type="button"
              onClick={() => scrollToCat("all")}
              aria-pressed={activeCat === "all"}
              className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-xs font-bold transition ${
                activeCat === "all"
                  ? "shadow-sm"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
              style={
                activeCat === "all"
                  ? { backgroundColor: primaryColor, color: readablePrimary }
                  : undefined
              }
            >
              <span className="flex items-center gap-2">
                <span>✦</span> All items
              </span>
              <span>{visibleProductCount}</span>
            </button>
            {catalogCategories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCat(category.id)}
                aria-pressed={activeCat === category.id}
                className={`mb-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-3 text-left text-xs font-semibold transition ${
                  activeCat === category.id
                    ? "shadow-sm"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
                style={
                  activeCat === category.id
                    ? { backgroundColor: primaryColor, color: readablePrimary }
                    : undefined
                }
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span>{category.icon}</span>
                  <span className="truncate">{category.name}</span>
                </span>
                <span className="shrink-0 opacity-70">
                  {filtered[category.id]?.length || 0}
                </span>
              </button>
            ))}
            {filterConfig && (
              <div className="mt-3 border-t border-slate-100 px-2 pt-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">
                  {typeMode === "diet" ? "Preference" : "Service type"}
                </p>
                <button
                  type="button"
                  onClick={() => setDietFilter("all")}
                  className={`mb-1 w-full rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${dietFilter === "all" ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}
                >
                  All
                </button>
                {[filterConfig.first, filterConfig.second].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDietFilter(option.value)}
                    className={`mb-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${dietFilter === option.value ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}
                  >
                    {typeMode === "diet" && (
                      <DietSymbol diet={option.value} title={option.label} />
                    )}
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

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

          {isAccommodation &&
            activeCat === "all" &&
            (roomsLoading || visibleRooms.length > 0) && (
              <section id="rooms" className="mb-10 scroll-mt-24 sm:mb-12">
                <div className="mb-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-slate-400">
                      Find your stay
                    </p>
                    <h2 className="mt-1 flex items-center gap-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                      <BedDouble className="h-5 w-5" /> Rooms &amp;
                      Accommodation
                    </h2>
                  </div>
                  {!roomsLoading && (
                    <span className="text-xs font-medium text-slate-400">
                      {visibleRooms.length} options
                    </span>
                  )}
                </div>

                {roomsLoading ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {[0, 1].map((index) => (
                      <div
                        key={index}
                        className="h-72 animate-pulse rounded-3xl bg-white/70"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {visibleRooms.map((room) => {
                      const action = getRoomAction(room);
                      return (
                        <Card
                          key={room.id}
                          className="group overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                        >
                          <div className="relative h-48 overflow-hidden bg-slate-100 sm:h-52">
                            {room.images?.[0] ? (
                              <img
                                loading="lazy"
                                src={room.images[0]}
                                alt={room.name}
                                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-5xl">
                                🛏️
                              </div>
                            )}
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-4 pt-12">
                              <p className="text-lg font-extrabold text-white drop-shadow">
                                {room.name}
                              </p>
                              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-white/75">
                                {room.type || "Room"}
                                {room.zone ? ` · ${room.zone}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="p-4 sm:p-5">
                            <div className="flex flex-wrap items-center gap-2">
                              {Number(room.capacity) > 0 && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600">
                                  <Users className="h-3.5 w-3.5" /> Up to{" "}
                                  {room.capacity}{" "}
                                  {Number(room.capacity) === 1
                                    ? "guest"
                                    : "guests"}
                                </span>
                              )}
                              {Array.isArray(room.amenities) &&
                                room.amenities.slice(0, 4).map((label) => (
                                  <span
                                    key={label}
                                    className="rounded-full border border-slate-200 px-3 py-1.5 text-[10px] font-medium text-slate-500"
                                  >
                                    {label}
                                  </span>
                                ))}
                            </div>
                            {room.description && (
                              <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-500">
                                {room.description}
                              </p>
                            )}
                            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                              <div>
                                {Number(room.price) > 0 ? (
                                  <p className="text-lg font-black text-slate-900">
                                    {inr(room.price)}
                                    <span className="ml-1 text-[10px] font-medium text-slate-400">
                                      / night
                                    </span>
                                  </p>
                                ) : (
                                  <p className="text-sm font-semibold text-slate-500">
                                    Enquire for price
                                  </p>
                                )}
                              </div>
                              <Button
                                size="sm"
                                asChild
                                className="h-10 rounded-xl px-4 font-bold shadow-sm"
                                style={{
                                  backgroundColor: primaryColor,
                                  color: readablePrimary,
                                }}
                              >
                                <a
                                  href={action.href}
                                  {...(action.external
                                    ? {
                                        target: "_blank",
                                        rel: "noopener noreferrer",
                                      }
                                    : {})}
                                >
                                  {action.label}
                                  <ChevronRight className="ml-1 h-4 w-4" />
                                </a>
                              </Button>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

          {catalogCategories.map((category) => {
            if (activeCat !== "all" && activeCat !== category.id) return null;
            const products = filtered[category.id] || [];
            if (!products.length) return null;

            return (
              <section
                key={category.id}
                ref={(element) => {
                  catRefs.current[category.id] = element;
                }}
                className="mb-10 scroll-mt-24 sm:mb-12"
              >
                <div className="mb-4 flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="mt-1 flex items-center gap-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                      <span>{category.icon}</span>
                      <span className="truncate">{category.name}</span>
                    </h2>
                  </div>
                  <span className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-slate-500 shadow-sm">
                    {products.length} items
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3 sm:gap-4">
                  <AnimatePresence mode="popLayout">
                    {products.map((product, index) => {
                      const discountPercent = getDiscountPercent(product);
                      const displayType =
                        typeMode === "gender"
                          ? detectServiceType(product)
                          : typeMode === "diet"
                            ? normalizeProductValue(
                                product?.diet,
                                productLabel.kind,
                              )
                            : null;
                      const productHref = getTenantUrl(
                        slug,
                        `/product/${productRef(product)}?cat=${encodeURIComponent(category.icon || "")}`,
                      );
                      const isCustomizable = Boolean(
                        product.variants?.length ||
                        product.addons?.length ||
                        product.isEggOption,
                      );

                      return (
                        <motion.div
                          key={product.id}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{
                            duration: 0.2,
                            delay: Math.min(index * 0.025, 0.2),
                          }}
                          className="min-w-0"
                        >
                          <Card
                            className={`group h-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-300 sm:rounded-3xl ${product.available ? "hover:-translate-y-1 hover:shadow-xl" : "opacity-75"}`}
                          >
                            <div className="flex gap-3 p-3 sm:flex-col sm:gap-0 sm:p-0">
                              <div className="relative h-[112px] w-[112px] shrink-0 overflow-hidden rounded-xl bg-slate-50 sm:h-44 sm:w-full sm:rounded-none sm:p-3">
                                <Link
                                  href={productHref}
                                  onClick={(event) =>
                                    showProduct(event, product, category.icon)
                                  }
                                  className="block h-full w-full"
                                >
                                  <div className="relative h-full w-full">
                                    {product.images?.[0] ? (
                                      <img
                                        loading="lazy"
                                        src={product.images[0]}
                                        alt={product.name}
                                        className={`h-full w-full object-contain transition-transform duration-500 group-hover:scale-105 ${!product.available ? "grayscale" : ""}`}
                                        onError={(event) => {
                                          event.currentTarget.style.display =
                                            "none";
                                          const fallback =
                                            event.currentTarget.parentElement?.querySelector(
                                              ".image-fallback",
                                            );
                                          if (fallback) {
                                            fallback.classList.remove("hidden");
                                            fallback.classList.add("flex");
                                          }
                                        }}
                                      />
                                    ) : null}
                                    <div
                                      className={`image-fallback absolute inset-0 items-center justify-center bg-slate-100 text-4xl text-slate-400 ${product.images?.[0] ? "hidden" : "flex"}`}
                                    >
                                      {category.icon}
                                    </div>
                                  </div>
                                </Link>

                                {discountPercent > 0 && product.available && (
                                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-rose-600 px-2 py-1 text-[9px] font-extrabold text-white shadow-sm sm:bottom-3 sm:left-3">
                                    {discountPercent}% OFF
                                  </span>
                                )}
                                {!product.available && (
                                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                                    <span className="rounded-full bg-white px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-800">
                                      Unavailable
                                    </span>
                                  </div>
                                )}
                                {typeMode === "gender" &&
                                  displayType !== "all" && (
                                    <span className="absolute left-1.5 top-1.5 rounded-full bg-white/95 px-2 py-1 text-[9px] font-bold text-slate-700 shadow-sm sm:left-3 sm:top-3">
                                      {displayType === "men"
                                        ? productLabel.labels[0]
                                        : displayType === "women"
                                          ? productLabel.labels[1]
                                          : "Unisex"}
                                    </span>
                                  )}
                                {typeMode === "diet" && (
                                  <span className="absolute left-1.5 top-1.5 rounded-lg bg-white/95 p-1.5 shadow-sm sm:left-3 sm:top-3">
                                    <DietSymbol
                                      diet={displayType}
                                      title={
                                        displayType === "veg"
                                          ? productLabel.labels[0]
                                          : productLabel.labels[1]
                                      }
                                    />
                                  </span>
                                )}
                                {badgeList(product.badges).length > 0 &&
                                  product.available && (
                                    <span className="absolute right-1.5 top-1.5 max-w-[75%] truncate rounded-full bg-amber-500 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-white shadow-sm sm:right-3 sm:top-3">
                                      {badgeList(product.badges).join(" · ")}
                                    </span>
                                  )}
                              </div>

                              <div className="flex min-w-0 flex-1 flex-col justify-between sm:p-4">
                                <div className="min-w-0">
                                  <Link
                                    href={productHref}
                                    onClick={(event) =>
                                      showProduct(event, product, category.icon)
                                    }
                                    className={`line-clamp-2 text-sm font-extrabold leading-snug tracking-tight sm:text-base ${product.available ? "text-slate-900 hover:underline" : "text-slate-500"}`}
                                  >
                                    {product.name}
                                  </Link>
                                  {product.description && (
                                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-slate-500 sm:mt-2 sm:text-xs">
                                      {product.description}
                                    </p>
                                  )}
                                </div>

                                <div className="mt-2 flex flex-wrap items-end justify-between gap-2 sm:mt-4">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-baseline gap-2">
                                      <span className="text-base font-black text-slate-900 sm:text-lg">
                                        {inr(
                                          product.discountPrice ||
                                            product.price,
                                        )}
                                      </span>
                                      {product.discountPrice &&
                                        Number(product.price) >
                                          Number(product.discountPrice) && (
                                          <span className="text-[11px] font-medium text-slate-400 line-through">
                                            {inr(product.price)}
                                          </span>
                                        )}
                                    </div>
                                  </div>

                                  {!product.available ? (
                                    <Button
                                      size="sm"
                                      disabled
                                      className="h-9 rounded-xl px-3 text-[11px]"
                                    >
                                      Unavailable
                                    </Button>
                                  ) : isCustomizable ? (
                                    <Link
                                      href={productHref}
                                      onClick={(event) =>
                                        showProduct(
                                          event,
                                          product,
                                          category.icon,
                                        )
                                      }
                                      className="shrink-0"
                                    >
                                      <Button
                                        size="sm"
                                        className="h-9 rounded-xl px-3 text-[11px] font-bold"
                                        style={{
                                          backgroundColor: primaryColor,
                                          color: readablePrimary,
                                        }}
                                      >
                                        Customize{" "}
                                        <ChevronRight className="ml-1 h-3.5 w-3.5" />
                                      </Button>
                                    </Link>
                                  ) : cartCounts[product.id] > 0 ? (
                                    <div className="flex h-9 shrink-0 items-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                      <button
                                        type="button"
                                        aria-label={`Remove one ${product.name}`}
                                        onClick={() => {
                                          const cartItem = items.find(
                                            (item) =>
                                              item.productId === product.id &&
                                              !item.variantLabel,
                                          );
                                          if (cartItem) {
                                            if (cartItem.qty > 1)
                                              updateQty(
                                                cartItem.lineId,
                                                cartItem.qty - 1,
                                              );
                                            else removeItem(cartItem.lineId);
                                          }
                                        }}
                                        className="grid h-9 w-9 place-items-center text-slate-700 transition hover:bg-slate-100"
                                      >
                                        <Minus className="h-4 w-4" />
                                      </button>
                                      <span className="min-w-7 text-center text-xs font-extrabold text-slate-900">
                                        {cartCounts[product.id]}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label={`Add one ${product.name}`}
                                        onClick={() =>
                                          quickAdd(product, category.icon)
                                        }
                                        className="grid h-9 w-9 place-items-center"
                                        style={{
                                          backgroundColor: primaryColor,
                                          color: readablePrimary,
                                        }}
                                      >
                                        <Plus className="h-4 w-4" />
                                      </button>
                                    </div>
                                  ) : (
                                    <Button
                                      size="sm"
                                      onClick={() =>
                                        quickAdd(product, category.icon)
                                      }
                                      className="h-9 shrink-0 rounded-xl px-3 text-[11px] font-bold shadow-sm"
                                      style={{
                                        backgroundColor: primaryColor,
                                        color: readablePrimary,
                                      }}
                                    >
                                      <Plus className="mr-1 h-3.5 w-3.5" /> Add
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </Card>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </section>
            );
          })}
        </main>

        {/* Desktop cart summary */}
        <aside className="hidden xl:block">
          <div className="sticky top-6 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Your selection
                </p>
                <h2 className="mt-1 text-base font-extrabold text-slate-900">
                  Order summary
                </h2>
              </div>
              <span
                className="grid h-9 min-w-9 place-items-center rounded-full px-2 text-xs font-extrabold"
                style={{
                  backgroundColor: `${primaryColor}18`,
                  color: primaryColor,
                }}
              >
                {cartItemCount}
              </span>
            </div>

            {cartItemCount > 0 ? (
              <>
                <div className="mt-4 max-h-[45vh] space-y-3 overflow-y-auto">
                  {(items || []).map((item, index) => (
                    <div
                      key={
                        item.lineId || `${item.productId || item.name}-${index}`
                      }
                      className="flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-bold text-slate-800">
                          {item.name || item.productName || "Item"}
                        </p>
                        {item.variantLabel && (
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {item.variantLabel}
                          </p>
                        )}
                        <p className="mt-1 text-[10px] text-slate-500">
                          {Number(item.qty) || 0} × {inr(cartUnitPrice(item))}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-slate-900">
                        {inr(cartUnitPrice(item) * (Number(item.qty) || 0))}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Estimated subtotal
                    </span>
                    <span className="text-lg font-black text-slate-900">
                      {inr(cartSubtotal)}
                    </span>
                  </div>
                  {typeof onCheckout === "function" && (
                    <Button
                      type="button"
                      onClick={onCheckout}
                      className="mt-4 h-11 w-full rounded-xl font-bold"
                      style={{
                        backgroundColor: primaryColor,
                        color: readablePrimary,
                      }}
                    >
                      Continue <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  )}
                  <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">
                    Delivery charges and final total are calculated at checkout.
                  </p>
                </div>
              </>
            ) : (
              <div className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center">
                <ShoppingBag className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-bold text-slate-700">
                  Your cart is empty
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Add something you love to get started.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile cart dock */}
      {cartItemCount > 0 && (
        <div className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 xl:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/95 p-3 text-white shadow-[0_16px_50px_-14px_rgba(0,0,0,0.6)] backdrop-blur-xl">
            <div
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
              style={{ backgroundColor: primaryColor, color: readablePrimary }}
            >
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold">
                {cartItemCount} {cartItemCount === 1 ? "item" : "items"} in cart
              </p>
              <p className="mt-0.5 text-sm font-black">
                {inr(cartSubtotal)}{" "}
                <span className="text-[10px] font-medium text-white/55">
                  estimated subtotal
                </span>
              </p>
            </div>
            {typeof onCheckout === "function" ? (
              <Button
                type="button"
                onClick={onCheckout}
                className="h-11 shrink-0 rounded-xl px-4 text-xs font-bold"
                style={{
                  backgroundColor: primaryColor,
                  color: readablePrimary,
                }}
              >
                View cart <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <span className="shrink-0 rounded-xl bg-white/10 px-3 py-2.5 text-[10px] font-bold text-white/80">
                Cart ready
              </span>
            )}
          </div>
        </div>
      )}

      {/* Store information and contact footer */}
      <footer className="mt-14 border-t border-slate-200 bg-white sm:mt-20">
        <div className="mx-auto max-w-[1500px] px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-14 lg:px-10">
          <div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr] lg:gap-10">
            {/* Brand and store introduction */}
            <div className="min-w-0 lg:pr-8">
              <div className="flex items-center gap-3">
                {t.logo ? (
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-slate-100 bg-white p-1.5 shadow-sm">
                    <img
                      src={t.logo}
                      alt={`${t.name || "Store"} logo`}
                      className="h-full w-full object-contain"
                    />
                  </div>
                ) : (
                  <div
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl font-black"
                    style={{
                      backgroundColor: `${primaryColor}15`,
                      color: primaryColor,
                    }}
                  >
                    {(t.name || "S").trim().charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                    Visit our store
                  </p>
                  <h2 className="mt-1 truncate text-lg font-extrabold tracking-tight text-slate-900">
                    {t.name || "Our Store"}
                  </h2>
                </div>
              </div>
              {t.tagline && (
                <p className="mt-4 max-w-sm text-sm leading-6 text-slate-500">
                  {t.tagline}
                </p>
              )}
              {t.address && (
                <a
                  href={getGoogleMapsUrl(t.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 flex max-w-sm items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs leading-5 text-slate-600 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                >
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: primaryColor }}
                  />
                  <span>
                    {t.address}
                    <span
                      className="mt-1 block font-semibold"
                      style={{ color: primaryColor }}
                    >
                      Get directions{" "}
                      <ChevronRight className="ml-0.5 inline h-3 w-3" />
                    </span>
                  </span>
                </a>
              )}
            </div>

            {/* Contact information */}
            <div className="border-t border-slate-100 pt-6 sm:border-t-0 sm:pt-0">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                Contact us
              </h3>
              <p className="mt-2 text-xs leading-5 text-slate-400">
                We would be happy to hear from you.
              </p>
              <div className="mt-4 space-y-3">
                {t.phone && (
                  <a
                    href={`tel:${normalizePhone(t.phone)}`}
                    className="inline-flex items-center justify-center rounded-full border border-slate-950 bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-900"
                  >
                    <Phone className="h-4 w-4 mr-2" />
                    Call Us
                  </a>
                )}
                {t.whatsappNumber && (
                  <a
                    href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center gap-3 text-sm text-slate-600 transition hover:text-slate-950"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-500 transition group-hover:bg-slate-100">
                      <MessageCircleMore className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        WhatsApp
                      </span>
                      <span className="font-semibold">Chat with us</span>
                    </span>
                  </a>
                )}
                {t.email && (
                  <a
                    href={`mailto:${t.email}`}
                    className="group flex items-center gap-3 text-sm text-slate-600 transition hover:text-slate-950"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-500 transition group-hover:bg-slate-100">
                      <span className="text-base font-bold">@</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Email
                      </span>
                      <span className="break-all font-semibold">{t.email}</span>
                    </span>
                  </a>
                )}
              </div>
            </div>

            {/* Business hours */}
            {!hideHours && (
              <div className="border-t border-slate-100 pt-6 sm:border-t-0 sm:pt-0">
                <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                  Opening hours
                </h3>
                <p className="mt-2 text-xs leading-5 text-slate-400">
                  Plan your visit with us.
                </p>
                <WeeklyHoursPopup businessHours={t.businessHours}>
                  <button
                    type="button"
                    className="mt-4 flex w-full max-w-xs items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-left transition hover:border-slate-200 hover:bg-slate-50"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-slate-500 shadow-sm">
                      <Clock className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Today's schedule
                      </span>
                      <span className="mt-0.5 block text-xs font-bold text-slate-700">
                        <TodayHours businessHours={t.businessHours} />
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </WeeklyHoursPopup>
                <p className="mt-3 text-[11px] leading-5 text-slate-400">
                  Tap to view the full weekly schedule.
                </p>
              </div>
            )}

            {/* Social presence */}
            {hasSocialLinks && (
              <div className="border-t border-slate-100 pt-6 sm:border-t-0 sm:pt-0">
                <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-slate-900">
                  Stay connected
                </h3>
                <p className="mt-2 text-xs leading-5 text-slate-400">
                  Follow us for updates, offers and more.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {t.socialLinks?.instagram && (
                    <a
                      href={t.socialLinks.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                    >
                      <Instagram className="h-[18px] w-[18px]" />
                    </a>
                  )}
                  {t.socialLinks?.facebook && (
                    <a
                      href={t.socialLinks.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      className="grid h-11 w-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                    >
                      <Facebook className="h-[18px] w-[18px]" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        <IndociaFooter primaryColor={primaryColor} />
      </footer>

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}
