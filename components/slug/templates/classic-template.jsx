"use client";

import { useRef, useState } from "react";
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
  ChevronDown,
  Check,
  MessageCircleMore,
} from "lucide-react";
import { getTenantUrl } from "@/lib/navigation";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { isServiceTemplate, normalizeProductValue } from "@/lib/product-types";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { badgeList } from "@/lib/badges";
import WeeklyHoursPopup from "@/components/slug/common/weekly-hours-popup";
import TodayHours from "@/components/slug/common/today-hours";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { isAlwaysOpenTemplate } from "@/lib/business-capabilities";
import { isOpenAroundTheClock } from "@/lib/business-hours";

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
   * a 24-hour desk), so the "today's hours" chip is hidden for them - as it is
   * for any store whose schedule already runs midnight to midnight.
   */
  const hideHours =
    isAlwaysOpenTemplate(t.template) ||
    isAlwaysOpenTemplate(t.industry) ||
    isOpenAroundTheClock(t.businessHours);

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

  /*
   * Which of the three segments (All, first, second) is active. The
   * moving highlight is positioned from this index rather than a
   * hand-tuned `left` class per option, so it stays centred as soon as
   * the chip width or the option labels change.
   */
  const filterIndex =
    !filterConfig || dietFilter === "all"
      ? 0
      : dietFilter === filterConfig.first.value
        ? 1
        : dietFilter === filterConfig.second.value
          ? 2
          : 0;

  const filterTextColor = (active) =>
    active ? getReadableTextColor(t.primaryColor) : "#737373";

  const [mobileCategoryOpen, setMobileCategoryOpen] = useState(false);

  const catRefs = useRef({});

  const filtered = {};
  const searchTerm = q.trim().toLowerCase();

  data.categories.forEach((c) => {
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

  const activeCategory =
    activeCat === "all"
      ? {
          id: "all",
          name: "All categories",
          icon: isSalon ? "✂️" : "🍽️",
        }
      : data.categories.find((c) => c.id === activeCat) || {
          id: "all",
          name: "All categories",
          icon: isSalon ? "✂️" : "🍽️",
        };

  const scrollToCat = (cid) => {
    setActiveCat(cid);
    setMobileCategoryOpen(false);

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
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 backdrop-blur transition-opacity hover:opacity-85"
                >
                  <Clock className="h-3 w-3 shrink-0" />
                  <TodayHours businessHours={t.businessHours} />
                </button>
              </WeeklyHoursPopup>
            )}

            {t.phone && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 backdrop-blur">
                <Phone className="h-3 w-3 shrink-0" />

                <Link href={`tel:+91-${t.phone}`}>+91-{t.phone}</Link>
              </span>
            )}
          </div>

          <div className="mt-2 flex items-end justify-between gap-2">
            {t.address && (
              <span className="inline-flex w-fit max-w-full items-start gap-1 rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur">
                <MapPin className="mt-[2px] h-3 w-3 shrink-0" />

                <span className="min-w-0 max-w-[calc(100vw-4rem)] break-words">
                  {t.address}
                </span>
              </span>
            )}

            {filterConfig && (
              <div className="ml-auto shrink-0">
                <div
                  className="
                  relative flex h-8 w-[200px]
                  items-center
                  overflow-hidden
                  rounded-full
                  border border-neutral-200
                  bg-neutral-100
                  p-1
                  shadow-inner
                "
                >
                  <div
                    className="
                    absolute bottom-1 top-1
                    rounded-full
                    bg-white
                    shadow-[0_2px_8px_rgba(0,0,0,0.15)]
                    transition-all duration-300
                  "
                    style={{
                      left: `calc(4px + (100% - 8px) / 3 * ${filterIndex})`,
                      width: "calc((100% - 8px) / 3)",
                    }}
                  />

                  <button
                    type="button"
                    onClick={() => setDietFilter("all")}
                    className="
                    relative z-10
                    flex h-full flex-1
                    items-center justify-center
                    text-[11px] font-semibold
                    active:scale-90
                  "
                    style={{
                      color: filterTextColor(dietFilter === "all"),
                    }}
                    aria-pressed={dietFilter === "all"}
                  >
                    All
                  </button>

                  {typeMode === "gender" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setDietFilter(filterConfig.first.value)}
                        className="
                        relative z-10
                        flex h-full flex-1
                        items-center justify-center
                        text-[10px] font-semibold
                        active:scale-90
                      "
                        style={{
                          color: filterTextColor(
                            dietFilter === filterConfig.first.value,
                          ),
                        }}
                        aria-pressed={
                          dietFilter === filterConfig.first.value
                        }
                      >
                        {filterConfig.first.label}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDietFilter(filterConfig.second.value)}
                        className="
                        relative z-10
                        flex h-full flex-1
                        items-center justify-center
                        text-[10px] font-semibold
                        active:scale-90
                      "
                        style={{
                          color: filterTextColor(
                            dietFilter === filterConfig.second.value,
                          ),
                        }}
                        aria-pressed={
                          dietFilter === filterConfig.second.value
                        }
                      >
                        {filterConfig.second.label}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setDietFilter(filterConfig.first.value)}
                        className="
                        relative z-10
                        flex h-full flex-1
                        items-center justify-center
                        active:scale-90
                      "
                        style={{
                          color: filterTextColor(
                            dietFilter === filterConfig.first.value,
                          ),
                        }}
                        aria-label={filterConfig.first.label}
                        aria-pressed={
                          dietFilter === filterConfig.first.value
                        }
                      >
                        <span className="flex min-w-0 items-center justify-center gap-1">
                          <DietSymbol
                            diet={filterConfig.first.value}
                            title={filterConfig.first.label}
                          />
                          <span className="truncate text-[10px] font-semibold">
                            {filterConfig.first.label}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDietFilter(filterConfig.second.value)}
                        className="
                        relative z-10
                        flex h-full flex-1
                        items-center justify-center
                        active:scale-90
                      "
                        style={{
                          color: filterTextColor(
                            dietFilter === filterConfig.second.value,
                          ),
                        }}
                        aria-label={filterConfig.second.label}
                        aria-pressed={
                          dietFilter === filterConfig.second.value
                        }
                      >
                        <span className="flex min-w-0 items-center justify-center gap-1">
                          <DietSymbol
                            diet={filterConfig.second.value}
                            title={filterConfig.second.label}
                          />
                          <span className="truncate text-[10px] font-semibold">
                            {filterConfig.second.label}
                          </span>
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="container relative z-10 mx-auto -mt-6 px-4">
        <div className="flex items-center gap-2 rounded-2xl bg-white p-3 shadow-xl">
          <Search className="ml-2 h-5 w-5 text-neutral-400" />

          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              /* A search should look across the whole catalogue, not only
                 whichever category the shopper viewed previously. */
              setActiveCat("all");
            }}
            placeholder="Search products..."
            className="border-0 bg-transparent text-slate-900 caret-slate-900 shadow-none placeholder:text-neutral-400 focus-visible:ring-0"
          />
        </div>
      </div>

      <div className="sticky top-14 z-20 mt-6 border-b bg-white/90 backdrop-blur">
        <div className="container mx-auto px-4 py-2">
          <div className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMobileCategoryOpen((prev) => !prev)}
              className="
                flex w-full
                items-center justify-between
                rounded-xl
                border
                px-4 py-3
                text-sm
                font-semibold
                shadow-sm
              "
              style={{
                backgroundColor: t.primaryColor,
                borderColor: t.primaryColor,
                color: getReadableColor(t.primaryColor),
              }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-lg">{activeCategory.icon}</span>

                <span
                  className="truncate"
                  style={{
                    color: getReadableColor(t.primaryColor),
                  }}
                >
                  {activeCategory.name}
                </span>
              </div>

              <ChevronDown
                className={`h-5 w-5 shrink-0 transition-transform ${
                  mobileCategoryOpen ? "rotate-180" : ""
                }`}
                style={{
                  color: getReadableColor(t.primaryColor),
                }}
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
                  className="
                    absolute
                    left-0 right-0 top-full
                    z-50 mt-2
                    max-h-[60vh]
                    overflow-y-auto
                    rounded-2xl
                    border
                    p-2
                    shadow-2xl
                  "
                  style={{ backgroundColor: t.primaryColor }}
                >
                  <button
                    type="button"
                    onClick={() => scrollToCat("all")}
                    className={`
                      flex w-full
                      items-center justify-between
                      rounded-xl
                      px-3 py-3
                      text-left text-sm
                      ${
                        activeCat === "all"
                          ? "font-semibold"
                          : "hover:bg-slate-500/20"
                      }
                    `}
                    style={
                      activeCat === "all"
                        ? {
                            backgroundColor: `${t.primaryColor}12`,
                            color: getReadableColor(t.primaryColor),
                          }
                        : {
                            color: getReadableColor(t.primaryColor),
                          }
                    }
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-lg">{isSalon ? "✂️" : "🍽️"}</span>
                      <span>All categories</span>
                    </span>

                    {activeCat === "all" && (
                      <Check
                        className="h-4 w-4"
                        style={{
                          color: getReadableColor(t.primaryColor),
                        }}
                      />
                    )}
                  </button>

                  {data.categories.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => scrollToCat(c.id)}
                      className={`
                        flex w-full
                        items-center justify-between
                        rounded-xl
                        px-3 py-3
                        text-left text-sm
                        ${
                          activeCat === c.id
                            ? "font-semibold"
                            : "hover:bg-slate-500/20"
                        }
                      `}
                      style={
                        activeCat === c.id
                          ? {
                              backgroundColor: `${t.primaryColor}12`,
                              color: getReadableColor(t.primaryColor),
                            }
                          : {
                              color: getReadableColor(t.primaryColor),
                            }
                      }
                    >
                      <span className="flex items-center gap-3">
                        <span className="text-lg">{c.icon}</span>
                        <span>{c.name}</span>
                      </span>

                      {activeCat === c.id && (
                        <Check
                          className="h-4 w-4"
                          style={{
                            color: getReadableColor(t.primaryColor),
                          }}
                        />
                      )}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="hidden items-center gap-2 overflow-x-auto py-1 no-scrollbar md:flex">
            <button
              type="button"
              onClick={() => scrollToCat("all")}
              className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${
                activeCat === "all"
                  ? "text-white shadow"
                  : "bg-neutral-300 text-neutral-700 hover:bg-neutral-200"
              }`}
              style={
                activeCat === "all"
                  ? {
                      background: t.primaryColor,
                      color: getReadableColor(t.primaryColor),
                    }
                  : {}
              }
            >
              🍽️ All
            </button>

            {data.categories.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => scrollToCat(c.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${
                  activeCat === c.id
                    ? "shadow"
                    : "bg-neutral-300 text-neutral-700 hover:bg-neutral-200"
                }`}
                style={
                  activeCat === c.id
                    ? {
                        background: t.primaryColor,
                        color: getReadableColor(t.primaryColor),
                      }
                    : {}
                }
              >
                <span className="mr-1">{c.icon}</span>
                {c.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 pb-32">
        {searchTerm && visibleProductCount === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center shadow-sm">
            <p className="text-base font-semibold text-slate-800">
              No products found for &ldquo;{q.trim()}&rdquo;
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try a different product name or clear your search.
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() => setQ("")}
            >
              Clear search
            </Button>
          </div>
        )}
        {data.categories.map((c) => {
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
                          className={`overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-sm transition-all duration-300 ${
                            !p.available
                              ? "opacity-75"
                              : "hover:-translate-y-[4px] hover:shadow-xl"
                          }`}
                        >
                          <div className="grid h-full grid-cols-[125px_minmax(0,1fr)] items-center gap-3 p-[10px]">
                            <div
                              className={`group relative block h-[120px] w-[120px] overflow-hidden rounded-xl bg-slate-100 ${
                                p.available
                                  ? "transition duration-300 hover:scale-[1.03]"
                                  : "cursor-not-allowed"
                              }`}
                            >
                              <Link
                                href={getTenantUrl(
                                  slug,
                                  `/product/${p.id}?cat=${encodeURIComponent(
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
                                      className={`h-full w-full object-cover ${
                                        !p.available ? "grayscale" : ""
                                      }`}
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
                                    className={`image-fallback absolute inset-0 items-center justify-center bg-slate-100 text-4xl text-slate-400 ${
                                      p.images?.[0] ? "hidden" : "flex"
                                    }`}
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
                                        `/product/${p.id}?cat=${encodeURIComponent(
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
                                      className="mt-2 cursor-not-allowed"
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
                                        `/product/${p.id}?cat=${encodeURIComponent(
                                          c.icon || "",
                                        )}`,
                                      )}
                                      onClick={(event) =>
                                        showProduct(event, p, c.icon)
                                      }
                                    >
                                      <Button
                                        className="mt-2 w-full"
                                        size="sm"
                                        style={{
                                          background: t.primaryColor,
                                          color: getReadableColor(
                                            t.primaryColor,
                                          ),
                                        }}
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
                                          className="mt-2"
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
              <p className="mt-3 flex items-center gap-2">
                <MapPin className="h-4 w-4" />
                {t.address}
              </p>
            )}
          </div>

          <div>
            <h3 className="text-base font-semibold text-foreground">Contact</h3>

            <div className="mt-3 space-y-2">
              {t.whatsappNumber && (
                <a
                  href={`https://wa.me/91${t.whatsappNumber}`}
                  className="flex items-center gap-2 hover:underline"
                >
                  <MessageCircleMore className="h-4 w-4" />
                  WhatsApp: {t.whatsappNumber}
                </a>
              )}

              {t.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  <Link href={`tel:+91-${t.phone}`}>+91-{t.phone}</Link>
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
