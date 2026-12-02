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
} from "lucide-react";
import { getGoogleMapsUrl, getTenantUrl } from "@/lib/navigation";
import { productRef } from "@/lib/product-slug";
import {
  normalizePhone,
  whatsappNumber as waNumber,
} from "@/lib/phone";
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
import {
  isDayOpenAllDay,
  isOpenAroundTheClock,
} from "@/lib/business-hours";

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

  return (
    <>
      <div
        className="relative h-64 w-full md:h-80"
        style={{
          backgroundImage: `url(${t.banner})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

        <div className="absolute bottom-8 left-4 right-4 text-white">
          {t.tagline && (
            <p className="mb-2 max-w-2xl text-sm text-white/90 drop-shadow md:text-base">
              {t.tagline.length > 50
                ? `${t.tagline.slice(0, 50)}...`
                : t.tagline}
            </p>
          )}

          <div className="flex items-center gap-2 text-xs">
            {!hideHours && (
              <WeeklyHoursPopup businessHours={t.businessHours}>
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full /20 px-3 py-1 backdrop-blur transition-opacity hover:opacity-85 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                >
                  <Clock className="h-3 w-3 shrink-0" />
                  <TodayHours
                    businessHours={t.businessHours}
                    variant="light"
                  />
                </button>
              </WeeklyHoursPopup>
            )}

            {t.phone && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 backdrop-blur">
                <Phone className="h-3 w-3 shrink-0" />

                <Link href={`tel:${normalizePhone(t.phone)}`}>
                  {normalizePhone(t.phone)}
                </Link>
              </span>
            )}
          </div>

          <div className="mt-2 flex items-end justify-between gap-2">
            {t.address && (
              <a
                href={getGoogleMapsUrl(t.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit max-w-full items-start gap-1 rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur hover:underline"
              >
                <MapPin className="mt-[2px] h-3 w-3 shrink-0" />

                <span className="min-w-0 max-w-[calc(100vw-4rem)] break-words">
                  {t.address}
                </span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Unified catalogue controls: search, dietary/service filter and categories */}
      <div className="container relative z-20 mx-auto -mt-6 px-4">
        <Card className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xl md:p-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
            <Search className="h-5 w-5 shrink-0 text-neutral-400" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActiveCat("all");
              }}
              placeholder={
                isAccommodation ? "Search rooms & products..." : "Search products..."
              }
              className="h-11 border-0 bg-transparent text-slate-900 caret-slate-900 shadow-none placeholder:text-neutral-400 focus-visible:ring-0"
            />
          </div>

          {filterConfig && (
            <>
              <div className="my-3 border-t border-slate-100" />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {typeMode === "diet" ? "Dietary preference" : "Service for"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDietFilter("all")}
                    aria-pressed={dietFilter === "all"}
                    className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${ dietFilter === "all" ? "border-transparent shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
                    style={
                      dietFilter === "all"
                        ? {
                            backgroundColor: t.primaryColor,
                            color: getReadableColor(t.primaryColor),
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
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition ${ selected ? "border-transparent shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
                        style={
                          selected
                            ? {
                                backgroundColor: t.primaryColor,
                                color: getReadableColor(t.primaryColor),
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
            </>
          )}

          <div className="my-3 border-t border-slate-100" />
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Categories
              </span>
              <span className="text-xs text-slate-400">
                {catalogCategories.length} categories
              </span>
            </div>
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible">
              <button
                type="button"
                onClick={() => scrollToCat("all")}
                aria-pressed={activeCat === "all"}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition ${ activeCat === "all" ? "shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200" }`}
                style={
                  activeCat === "all"
                    ? {
                        backgroundColor: t.primaryColor,
                        color: getReadableColor(t.primaryColor),
                      }
                    : undefined
                }
              >
                {isAccommodation ? "🛏️" : isSalon ? "✂️" : "🍽️"} All categories
              </button>
              {catalogCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => scrollToCat(c.id)}
                  aria-pressed={activeCat === c.id}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition ${ activeCat === c.id ? "shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200" }`}
                  style={
                    activeCat === c.id
                      ? {
                          backgroundColor: t.primaryColor,
                          color: getReadableColor(t.primaryColor),
                        }
                      : undefined
                  }
                >
                  <span className="mr-1">{c.icon}</span>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="container mx-auto px-4 py-8 pb-32">
        {searchTerm && visibleItemCount === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center shadow-sm">
            <p className="text-base font-semibold text-slate-800">
              {isAccommodation
                ? `No rooms or products found for “${q.trim()}”`
                : `No products found for “${q.trim()}”`}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try a different name or clear your search.
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => setQ("")}
            >
              Clear search
            </Button>
          </div>
        )}
        {isAccommodation &&
          activeCat === "all" &&
          (roomsLoading || visibleRooms.length > 0) && (
            <section id="rooms" className="mb-10 scroll-mt-24">
              <h2
                className="mb-4 flex items-center gap-2 text-2xl font-bold"
                style={{
                  color: getReadableColor(pageBg),
                }}
              >
                <BedDouble className="h-6 w-6" />
                Rooms &amp; Accommodation
              </h2>

              {roomsLoading ? (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {[0, 1, 2].map((index) => (
                    <div
                      key={index}
                      className="h-72 animate-pulse rounded-[18px] bg-slate-200/70"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {visibleRooms.map((room) => {
                    const action = getRoomAction(room);

                    return (
                      <Card
                        key={room.id}
                        className="overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-sm"
                      >
                        <div className="relative h-40 w-full overflow-hidden bg-slate-100">
                          {room.images?.[0] ? (
                            <img
                              loading="lazy"
                              src={room.images[0]}
                              alt={room.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-4xl">
                              🛏️
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-2 p-4">
                          <div>
                            <h3 className="text-base font-bold text-slate-900">
                              {room.name}
                            </h3>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                              {room.type || "room"}
                              {room.zone ? ` · ${room.zone}` : ""}
                            </p>
                          </div>

                          {Number(room.capacity) > 0 && (
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                              <Users className="h-3.5 w-3.5" />
                              Sleeps up to {room.capacity}{" "}
                              {Number(room.capacity) === 1 ? "guest" : "guests"}
                            </p>
                          )}

                          {room.description && (
                            <p className="text-sm leading-6 text-slate-500 line-clamp-2">
                              {room.description}
                            </p>
                          )}

                          {Array.isArray(room.amenities) &&
                            room.amenities.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {room.amenities.slice(0, 4).map((label) => (
                                  <span
                                    key={label}
                                    className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                                  >
                                    {label}
                                  </span>
                                ))}
                              </div>
                            )}

                          <div className="mt-1 flex items-end justify-between gap-2">
                            <div>
                              {Number(room.price) > 0 ? (
                                <p className="text-base font-black text-slate-900">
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
                              style={{
                                backgroundColor: t.primaryColor,
                                color: getReadableColor(t.primaryColor),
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
        {catalogCategories.map((c) => {
          if (activeCat !== "all" && activeCat !== c.id) {
            return null;
          }

          const prods = filtered[c.id] || [];

          if (!prods.length) {
            return null;
          }

          return (
            <section
              key={c.id}
              ref={(el) => {
                catRefs.current[c.id] = el;
              }}
              className="mb-10 scroll-mt-24"
            >
              <h2
                className="mb-4 flex items-center gap-2 text-2xl font-bold"
                style={{
                  color: getReadableColor(pageBg),
                }}
              >
                <span>{c.icon}</span>
                {c.name}
              </h2>

              <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                <AnimatePresence>
                  {prods.map((p, i) => {
                    const discountPercent = getDiscountPercent(p);
                    const displayType =
                      typeMode === "gender"
                        ? detectServiceType(p)
                        : typeMode === "diet"
                          ? normalizeProductValue(p?.diet, productLabel.kind)
                          : null;

                    return (
                      <motion.div
                        key={p.id}
                        initial={{
                          opacity: 0,
                          y: 12,
                        }}
                        animate={{
                          opacity: 1,
                          y: 0,
                        }}
                        transition={{
                          delay: 0.03 * i,
                        }}
                      >
                        <Card
                          className={`overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-sm transition-all duration-300 ${ !p.available ? "opacity-75" : "hover:-translate-y-[4px] hover:shadow-xl" }`}
                        >
                          <div className="grid h-full grid-cols-[125px_minmax(0,1fr)] items-center gap-3 p-[10px]">
                            <div
                              className={`group relative block h-[120px] w-[120px] overflow-hidden rounded-xl bg-slate-100 p-1 ${ p.available ? "" : "cursor-not-allowed" }`}
                            >
                              <Link
                                href={getTenantUrl(
                                  slug,
                                  `/product/${productRef(p)}?cat=${encodeURIComponent(
                                    c.icon || "",
                                  )}`,
                                )}
                                onClick={(event) =>
                                  showProduct(event, p, c.icon)
                                }
                              >
                                <div className="relative h-full w-full">
                                  {p.images?.[0] ? (
                                    <img
                                      loading="lazy"
                                      src={p.images[0]}
                                      alt={p.name}
                                      className={`h-full w-full object-contain ${ !p.available ? "grayscale" : "" }`}
                                      onError={(e) => {
                                        e.currentTarget.style.display = "none";

                                        const fallback =
                                          e.currentTarget.parentElement?.querySelector(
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
                                    className={`image-fallback absolute inset-0 items-center justify-center bg-slate-100 text-4xl text-slate-400 ${ p.images?.[0] ? "hidden" : "flex" }`}
                                  >
                                    {c.icon}
                                  </div>
                                </div>
                              </Link>

                              {!p.available && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                                  <span className="rounded-full bg-white px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-800 shadow-lg">
                                    Unavailable
                                  </span>
                                </div>
                              )}

                              {typeMode === "gender" &&
                                displayType !== "all" && (
                                  <div className="absolute left-1 top-1 rounded-full bg-white/90 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-slate-700 shadow-sm">
                                    {displayType === "men"
                                      ? productLabel.labels[0]
                                      : displayType === "women"
                                        ? productLabel.labels[1]
                                        : "Unisex"}
                                  </div>
                                )}

                              {typeMode === "diet" && (
                                <div className="absolute left-1 top-1 inline-flex items-center gap-2 rounded-lg bg-white/90 px-[0.15rem] py-[0.15rem] text-xs font-semibold text-slate-900 shadow-sm">
                                  <DietSymbol
                                    diet={displayType}
                                    title={
                                      displayType === "veg"
                                        ? productLabel.labels[0]
                                        : productLabel.labels[1]
                                    }
                                  />
                                </div>
                              )}

                              {badgeList(p.badges).length > 0 &&
                                p.available && (
                                  <span className="absolute bottom-1 left-1 rounded-full bg-amber-500 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm">
                                    {badgeList(p.badges).join(" · ")}
                                  </span>
                                )}
                            </div>

                            <div className="flex h-full flex-col justify-center gap-3">
                              <div>
                                <div className="flex items-start justify-between gap-3">
                                  {p.available ? (
                                    <Link
                                      href={getTenantUrl(
                                        slug,
                                        `/product/${productRef(p)}?cat=${encodeURIComponent(
                                          c.icon || "",
                                        )}`,
                                      )}
                                      onClick={(event) =>
                                        showProduct(event, p, c.icon)
                                      }
                                      className="min-w-0 text-[15px] font-semibold leading-[1.3] text-slate-900 line-clamp-2 hover:underline"
                                    >
                                      {p.name}
                                    </Link>
                                  ) : (
                                    <span className="min-w-0 text-[15px] font-semibold leading-[1.3] text-slate-500 line-clamp-2">
                                      {p.name}
                                    </span>
                                  )}
                                </div>

                                <p className="text-[15px] leading-6 text-slate-500 line-clamp-2">
                                  {p.description}
                                </p>

                                <div className="flex flex-col justify-between sm:flex-row">
                                  <div className="flex flex-row items-center gap-2 sm:flex-col sm:items-start sm:gap-2">
                                    <div className="text-[15px] font-bold text-slate-900">
                                      {inr(p.discountPrice || p.price)}
                                    </div>

                                    {p.discountPrice && discountPercent && (
                                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm">
                                        {discountPercent}% OFF
                                      </span>
                                    )}
                                  </div>

                                  {!p.available ? (
                                    <Button
                                      className="mt-2 cursor-not-allowed border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                      size="sm"
                                      disabled
                                    >
                                      Unavailable
                                    </Button>
                                  ) : p.variants?.length ||
                                    p.addons?.length ||
                                    p.isEggOption ? (
                                    <Link
                                      href={getTenantUrl(
                                        slug,
                                        `/product/${productRef(p)}?cat=${encodeURIComponent(
                                          c.icon || "",
                                        )}`,
                                      )}
                                      onClick={(event) =>
                                        showProduct(event, p, c.icon)
                                      }
                                    >
                                      <Button
                                        className="mt-2 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                        size="sm"
                                      >
                                        Customize →
                                      </Button>
                                    </Link>
                                  ) : (
                                    <>
                                      {cartCounts[p.id] > 0 ? (
                                        <div
                                          className="mt-2 flex h-8 overflow-hidden rounded-lg border md:w-1/2"
                                          style={{
                                            borderColor: getReadableTextColor(
                                              t.primaryColor,
                                              "#ffffff",
                                            ),
                                          }}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const item = items.find(
                                                (i) =>
                                                  i.productId === p.id &&
                                                  !i.variantLabel,
                                              );

                                              if (item) {
                                                if (item.qty > 1) {
                                                  updateQty(
                                                    item.lineId,
                                                    item.qty - 1,
                                                  );
                                                } else {
                                                  removeItem(item.lineId);
                                                }
                                              }
                                            }}
                                            className="flex h-full w-1/3 items-center justify-center hover:bg-neutral-100"
                                          >
                                            <Minus className="h-4 w-4" />
                                          </button>

                                          <span className="flex h-full min-w-8 w-1/3 items-center justify-center px-1 text-sm font-bold">
                                            {cartCounts[p.id]}
                                          </span>

                                          <button
                                            type="button"
                                            onClick={() => quickAdd(p, c.icon)}
                                            className="flex h-full w-1/3 items-center justify-center text-white"
                                            style={{
                                              background: t.primaryColor,
                                              color: getReadableColor(
                                                t.primaryColor,
                                              ),
                                            }}
                                          >
                                            <Plus className="h-4 w-4" />
                                          </button>
                                        </div>
                                      ) : (
                                        <Button
                                          className="mt-2 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                          size="sm"
                                          onClick={() => quickAdd(p, c.icon)}
                                          style={{
                                            background: t.primaryColor,
                                            color: getReadableColor(
                                              t.primaryColor,
                                            ),
                                          }}
                                        >
                                          <Plus className="mr-1 h-4 w-4" />
                                          Add
                                        </Button>
                                      )}
                                    </>
                                  )}
                                </div>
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
      </div>

      <footer className="border-t bg-white pt-10">
        <div className="container mx-auto grid gap-6 px-4 text-sm text-muted-foreground md:grid-cols-3">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              {t.name}
            </h3>

            <p className="mt-2 text-sm">{t.tagline}</p>

            {t.address && (
              <a
                href={getGoogleMapsUrl(t.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex items-center gap-2 hover:underline"
              >
                <MapPin className="h-4 w-4" />
                {t.address}
              </a>
            )}
          </div>

          <div>
            <h3 className="text-base font-semibold text-foreground">Contact</h3>

            <div className="mt-3 space-y-2">
              {t.whatsappNumber && (
                <a
                  href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                  className="flex items-center gap-2 hover:underline"
                >
                  <MessageCircleMore className="h-4 w-4" />
                  WhatsApp: {t.whatsappNumber}
                </a>
              )}

              {t.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  <Link href={`tel:${normalizePhone(t.phone)}`}>
                    {normalizePhone(t.phone)}
                  </Link>
                </div>
              )}

              {t.email && (
                <a
                  href={`mailto:${t.email}`}
                  className="flex items-center gap-2 hover:underline"
                >
                  <span className="grid h-4 w-4 place-items-center">📧</span>
                  {t.email}
                </a>
              )}
            </div>
          </div>

          {hasSocialLinks && (
            <div>
              <h3 className="text-base font-semibold text-foreground">Follow</h3>

              <div className="mt-3 space-y-2">
                {t.socialLinks?.instagram && (
                  <a
                    href={t.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 hover:underline"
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
                    className="flex items-center gap-2 hover:underline"
                  >
                    <Facebook className="h-4 w-4" />
                    Facebook
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <IndociaFooter primaryColor={t.primaryColor} />
      </footer>

      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }

        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </>
  );
}
