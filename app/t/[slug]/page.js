"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import MenuMode from "@/components/slug/modes/menu-mode";
import {
  Search,
  ShoppingBag,
  Clock,
  MapPin,
  Phone,
  Instagram,
  Plus,
  Facebook,
  Minus,
  ChevronDown,
  Check,
  SquareDot,
} from "lucide-react";
import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";

const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

const detectDiet = (product) => {
  if (product.diet) return product.diet;

  const text =
    `${product.name || ""} ${product.description || ""}`.toLowerCase();

  if (
    /non[- ]?veg|nonveg|non veg|chicken|mutton|fish|prawns|prawn|meat/.test(
      text,
    )
  ) {
    return "nonveg";
  }

  if (/veg|vegetarian|vegan|plant-based/.test(text)) {
    return "veg";
  }

  return "all";
};

const getDiscountPercent = (product) => {
  if (!product.discountPrice || !product.price) return null;

  return Math.round(100 - (product.discountPrice / product.price) * 100);
};

export default function StorefrontPage() {
  const { slug } = useParams();
  const searchParams = useSearchParams();

  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [dietFilter, setDietFilter] = useState("all");

  const [storefrontMode, setStorefrontMode] = useState("web");

  const [mobileCategoryOpen, setMobileCategoryOpen] = useState(false);

  // Category section references
  const catRefs = useRef({});

  const { items, setTenant, addItem, removeItem, updateQty } = useCart();

  // =========================================================
  // LOAD STOREFRONT
  // =========================================================
  useEffect(() => {
    const urlMode = new URLSearchParams(window.location.search).get("mode");

    if (urlMode === "menu") {
      setStorefrontMode("menu");
      sessionStorage.setItem("indocia-storefront-mode", "menu");
      return;
    }

    const savedMode = sessionStorage.getItem("indocia-storefront-mode");

    if (savedMode === "menu") {
      setStorefrontMode("menu");
    } else {
      setStorefrontMode("web");
    }
  }, []);

  useEffect(() => {
    if (!slug) return;

    fetch(`/api/tenant/${slug}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setTenant(slug);
      })
      .catch((error) => {
        console.error("Failed to load storefront:", error);
      });
  }, [slug, setTenant]);

  // =========================================================
  // FILTER PRODUCTS
  // =========================================================

  const filtered = useMemo(() => {
    if (!data) return {};

    const byCat = {};

    data.categories.forEach((c) => {
      byCat[c.id] = [];
    });

    data.products.forEach((p) => {
      if (
        q &&
        !p.name.toLowerCase().includes(q.toLowerCase()) &&
        !p.description?.toLowerCase().includes(q.toLowerCase())
      ) {
        return;
      }

      const diet = detectDiet(p);

      if (dietFilter === "veg" && diet !== "veg") {
        return;
      }

      if (dietFilter === "nonveg" && diet !== "nonveg") {
        return;
      }

      if (byCat[p.categoryId]) {
        byCat[p.categoryId].push(p);
      }
    });

    return byCat;
  }, [data, q, dietFilter]);

  // =========================================================
  // CART COUNTS
  // =========================================================

  const cartCounts = useMemo(() => {
    return items.reduce((acc, item) => {
      acc[item.productId] = (acc[item.productId] || 0) + item.qty;
      return acc;
    }, {});
  }, [items]);

  // =========================================================
  // LOADING
  // =========================================================

  if (!data) {
    return (
      <div className="min-h-screen bg-neutral-50">
        <Skeleton className="h-72 w-full" />

        <div className="container mx-auto space-y-4 p-6">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  const t = data.tenant;

  const totalItems = items.reduce((s, i) => s + i.qty, 0);

  // =========================================================
  // CURRENT CATEGORY NAME
  // =========================================================

  const activeCategory =
    activeCat === "all"
      ? {
          id: "all",
          name: "All categories",
          icon: "🍽️",
        }
      : data.categories.find((c) => c.id === activeCat) || {
          id: "all",
          name: "All categories",
          icon: "🍽️",
        };

  // =========================================================
  // SCROLL TO CATEGORY
  // =========================================================

  const scrollToCat = (cid) => {
    setActiveCat(cid);

    // Close mobile dropdown
    setMobileCategoryOpen(false);

    if (cid === "all") {
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });

      return;
    }

    // Wait for dropdown animation/state update
    setTimeout(() => {
      catRefs.current[cid]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  // =========================================================
  // QUICK ADD
  // =========================================================

  const quickAdd = (p, cIcon) => {
    const unitPrice = p.discountPrice || p.price;

    addItem({
      productId: p.id,
      name: p.name,
      image: p.images?.[0],
      qty: 1,
      unitPrice,
      variantLabel: null,
      addons: [],
      diet: p.diet || "veg",
      catIcon: cIcon || "🍽️",
    });
  };

  return (
    <div
      className="min-h-screen"
      style={{
        background:
          storefrontMode === "web" ? t.accentColor || "#fafafa" : "#f4efe5",
      }}
    >
      {/* =====================================================
          MODE SWITCH
          WEB = ORIGINAL STOREFRONT
          MENU = DIARY STOREFRONT
      ===================================================== */}
      <div className="fixed right-4 top-4 z-[100] flex items-center gap-2">
        {/* MODE SWITCH */}
        <button
          type="button"
          onClick={() => {
            const nextMode = storefrontMode === "web" ? "menu" : "web";

            setStorefrontMode(nextMode);
            sessionStorage.setItem("indocia-storefront-mode", nextMode);

            const url = new URL(window.location.href);

            if (nextMode === "menu") {
              url.searchParams.set("mode", "menu");
            } else {
              url.searchParams.delete("mode");
            }

            window.history.replaceState({}, "", url.toString());
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg transition-transform hover:scale-105 active:scale-95"
          aria-label={
            storefrontMode === "web" ? "Open menu view" : "Open web view"
          }
        >
          {storefrontMode === "web" ? "📖" : "🌐"}
        </button>

        {/* CART */}
        <Link href={getTenantUrl(slug, "/cart")}>
          <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg">
            <ShoppingBag
              className="h-5 w-5"
              style={{
                color: t.primaryColor,
              }}
            />

            {totalItems > 0 && (
              <span
                className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{
                  background: t.primaryColor,
                }}
              >
                {totalItems}
              </span>
            )}
          </div>
        </Link>
      </div>

      {/* =====================================================
          MENU MODE
      ===================================================== */}

      {storefrontMode === "menu" && (
        <MenuMode
          data={data}
          slug={slug}
          storefrontMode={storefrontMode}
          q={q}
          setQ={setQ}
          activeCat={activeCat}
          setActiveCat={setActiveCat}
          dietFilter={dietFilter}
          setDietFilter={setDietFilter}
          items={items}
          cartCounts={cartCounts}
          quickAdd={quickAdd}
          removeItem={removeItem}
          updateQty={updateQty}
          t={t}
        />
      )}

      {storefrontMode === "web" && (
        <>
          {/* ALL YOUR EXISTING WEB MODE CODE HERE */}
          {/* =====================================================
          HERO
      ===================================================== */}

          <div
            className="relative h-64 w-full md:h-80"
            style={{
              backgroundImage: `url(${t.banner})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

            {/* TOP AREA */}
            <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-row gap-2">
                <div className="flex shrink-0 gap-3">
                  {t.logo && (
                    <img
                      src={t.logo}
                      alt={t.name}
                      className="h-14 w-14 shrink-0 rounded-full border-2 border-white object-cover"
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <h1
                    className="text-3xl font-black drop-shadow md:text-4xl"
                    style={{
                      color: t.primaryColor,
                    }}
                  >
                    {t.name}
                  </h1>

                  <p className="text-sm text-white opacity-90 md:text-base">
                    {t.tagline?.length > 50
                      ? `${t.tagline.slice(0, 50)}...`
                      : t.tagline}
                  </p>
                </div>
              </div>
            </div>

            {/* HERO DETAILS */}
            <div className="absolute bottom-8 left-4 right-4 text-white">
              {/* TOP ROW */}
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 backdrop-blur">
                  <Clock className="h-3 w-3 shrink-0" />
                  {t.businessHours?.open}-{t.businessHours?.close}
                </span>

                {t.phone && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 backdrop-blur">
                    <Phone className="h-3 w-3 shrink-0" />

                    <Link href={`tel:+91-${t.phone}`}>+91-{t.phone}</Link>
                  </span>
                )}
              </div>

              {/* BOTTOM ROW */}
              <div className="mt-2 flex items-end justify-between gap-2">
                {/* ADDRESS */}
                {t.address && (
                  <span className="inline-flex w-fit max-w-full items-start gap-1 rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur">
                    <MapPin className="mt-[2px] h-3 w-3 shrink-0" />

                    <span className="min-w-0 max-w-[calc(100vw-4rem)] break-words">
                      {t.address}
                    </span>
                  </span>
                )}

                {/* =================================================
                DIET FILTER
            ================================================= */}

                <div className="ml-auto shrink-0">
                  <div
                    className="
                  relative flex h-8 w-[118px]
                  items-center
                  overflow-hidden
                  rounded-full
                  border border-neutral-200
                  bg-neutral-100
                  p-1
                  shadow-inner
                "
                  >
                    {/* Sliding background */}
                    <div
                      className={`
                    absolute bottom-1 top-1
                    w-[36px]
                    rounded-full
                    bg-white
                    shadow-[0_2px_8px_rgba(0,0,0,0.15)]
                    transition-all duration-300
                    ${
                      dietFilter === "all"
                        ? "left-1"
                        : dietFilter === "veg"
                          ? "left-[41px]"
                          : "left-[80px]"
                    }
                  `}
                    />

                    {/* ALL */}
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
                        color:
                          dietFilter === "all" ? t.primaryColor : "#737373",
                      }}
                    >
                      All
                    </button>

                    {/* VEG */}
                    <button
                      type="button"
                      onClick={() => setDietFilter("veg")}
                      className="
                    relative z-10
                    flex h-full flex-1
                    items-center justify-center
                    active:scale-90
                  "
                      aria-label="Vegetarian"
                    >
                      <SquareDot
                        className={`
                      h-5 w-5 stroke-[4]
                      ${
                        dietFilter === "veg"
                          ? "text-green-500"
                          : "text-green-200 bg-transparent"
                      }
                    `}
                      />
                    </button>

                    {/* NON VEG */}
                    <button
                      type="button"
                      onClick={() => setDietFilter("nonveg")}
                      className="
                    relative z-10
                    flex h-full flex-1
                    items-center justify-center
                    active:scale-90
                  "
                      aria-label="Non-vegetarian"
                    >
                      <SquareDot
                        className={`
                      h-5 w-5 stroke-[4]
                      ${
                        dietFilter === "nonveg"
                          ? "text-red-500"
                          : "text-red-200 bg-transparent"
                      }
                    `}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* =====================================================
          SEARCH
      ===================================================== */}

          <div className="container relative z-10 mx-auto -mt-6 px-4">
            <div className="flex items-center gap-2 rounded-2xl bg-white p-3 shadow-xl">
              <Search className="ml-2 h-5 w-5 text-neutral-400" />

              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search products..."
                className="border-0 shadow-none focus-visible:ring-0"
              />
            </div>
          </div>

          {/* =====================================================
          CATEGORY NAVIGATION
      ===================================================== */}

          <div className="sticky top-0 z-20 mt-6 border-b bg-white/90 backdrop-blur">
            <div className="container mx-auto px-4 py-2">
              {/* =================================================
              MOBILE CATEGORY DROPDOWN
          ================================================= */}

              <div className="relative md:hidden">
                <button
                  type="button"
                  onClick={() => setMobileCategoryOpen((prev) => !prev)}
                  className="
                flex w-full
                items-center justify-between
                rounded-xl
                border
                bg-white
                px-4 py-3
                text-sm
                font-semibold
                shadow-sm
                transition
                active:scale-[0.99]
              "
                  style={{
                    borderColor: mobileCategoryOpen
                      ? t.primaryColor
                      : "#e5e7eb",
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-lg">{activeCategory.icon}</span>

                    <span
                      className="truncate"
                      style={{
                        color: t.primaryColor,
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
                      color: t.primaryColor,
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
                      transition={{
                        duration: 0.15,
                      }}
                      className="
                    absolute
                    left-0
                    right-0
                    top-full
                    z-50
                    mt-2
                    max-h-[60vh]
                    overflow-y-auto
                    rounded-2xl
                    border
                    bg-white
                    p-2
                    shadow-2xl
                  "
                    >
                      {/* ALL */}
                      <button
                        type="button"
                        onClick={() => scrollToCat("all")}
                        className={`
                      flex w-full
                      items-center
                      justify-between
                      rounded-xl
                      px-3
                      py-3
                      text-left
                      text-sm
                      transition
                      ${
                        activeCat === "all"
                          ? "font-semibold"
                          : "text-slate-700 hover:bg-slate-50"
                      }
                    `}
                        style={
                          activeCat === "all"
                            ? {
                                backgroundColor: `${t.primaryColor}12`,
                                color: t.primaryColor,
                              }
                            : {}
                        }
                      >
                        <span className="flex items-center gap-3">
                          <span className="text-lg">🍽️</span>
                          <span>All categories</span>
                        </span>

                        {activeCat === "all" && (
                          <Check
                            className="h-4 w-4"
                            style={{
                              color: t.primaryColor,
                            }}
                          />
                        )}
                      </button>

                      {/* CATEGORIES */}
                      {data.categories.map((c) => (
                        <button
                          type="button"
                          key={c.id}
                          onClick={() => scrollToCat(c.id)}
                          className={`
                          flex w-full
                          items-center
                          justify-between
                          rounded-xl
                          px-3
                          py-3
                          text-left
                          text-sm
                          transition
                          ${
                            activeCat === c.id
                              ? "font-semibold"
                              : "text-slate-700 hover:bg-slate-50"
                          }
                        `}
                          style={
                            activeCat === c.id
                              ? {
                                  backgroundColor: `${t.primaryColor}12`,
                                  color: t.primaryColor,
                                }
                              : {}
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
                                color: t.primaryColor,
                              }}
                            />
                          )}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* =================================================
              DESKTOP CATEGORY PILLS
          ================================================= */}

              <div className="hidden items-center gap-2 overflow-x-auto py-1 no-scrollbar md:flex">
                {/* ALL */}
                <button
                  type="button"
                  onClick={() => scrollToCat("all")}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${
                    activeCat === "all"
                      ? "text-white shadow"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                  style={
                    activeCat === "all"
                      ? {
                          background: t.primaryColor,
                        }
                      : {}
                  }
                >
                  🍽️ All
                </button>

                {/* CATEGORIES */}
                {data.categories.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => scrollToCat(c.id)}
                    className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${
                      activeCat === c.id
                        ? "text-white shadow"
                        : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                    }`}
                    style={
                      activeCat === c.id
                        ? {
                            background: t.primaryColor,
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

          {/* =====================================================
          PRODUCTS
      ===================================================== */}

          <div className="container mx-auto px-4 py-8 pb-32">
            {data.categories.map((c) => {
              // When a category is selected,
              // show only that category.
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
                  <h2 className="mb-4 flex items-center gap-2 text-2xl font-bold">
                    <span>{c.icon}</span>
                    {c.name}
                  </h2>

                  <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                    <AnimatePresence>
                      {prods.map((p, i) => {
                        const discountPercent = getDiscountPercent(p);

                        const displayDiet = detectDiet(p);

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
                                {/* PRODUCT IMAGE */}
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
                                      `/product/${p.id}?cat=${c.icon}`,
                                    )}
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
                                            e.currentTarget.style.display =
                                              "none";

                                            const fallback =
                                              e.currentTarget.parentElement?.querySelector(
                                                ".image-fallback",
                                              );

                                            if (fallback) {
                                              fallback.classList.remove(
                                                "hidden",
                                              );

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

                                  {/* UNAVAILABLE */}
                                  {!p.available && (
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                                      <span className="rounded-full bg-white px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-800 shadow-lg">
                                        Unavailable
                                      </span>
                                    </div>
                                  )}

                                  {/* DIET */}
                                  <div className="absolute left-1 top-1 inline-flex items-center gap-2 rounded-lg bg-white/90 px-[0.15rem] py-[0.15rem] text-xs font-semibold text-slate-900 shadow-sm">
                                    <SquareDot
                                      className={`h-5 w-5 stroke-[4] ${
                                        displayDiet === "nonveg"
                                          ? "text-red-500"
                                          : "text-green-500"
                                      }`}
                                    />
                                  </div>

                                  {/* BADGE */}
                                  {p.badges &&
                                    p.badges !== "" &&
                                    p.available && (
                                      <span className="absolute bottom-1 left-1 rounded-full bg-amber-500 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm">
                                        {p.badges}
                                      </span>
                                    )}
                                </div>

                                {/* PRODUCT DETAILS */}
                                <div className="flex h-full flex-col justify-center gap-3">
                                  <div>
                                    <div className="flex items-start justify-between gap-3">
                                      {p.available ? (
                                        <Link
                                          href={getTenantUrl(
                                            slug,
                                            `/product/${p.id}?cat=${c.icon}`,
                                          )}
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
                                      {/* PRICE */}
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

                                      {/* PRODUCT ACTIONS */}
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
                                            `/product/${p.id}?cat=${c.icon}`,
                                          )}
                                        >
                                          <Button
                                            className="mt-2 w-full"
                                            size="sm"
                                            style={{
                                              background: t.primaryColor,
                                              color: "white",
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
                                                borderColor: t.primaryColor,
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
                                                onClick={() =>
                                                  quickAdd(p, c.icon)
                                                }
                                                className="flex h-full w-1/3 items-center justify-center text-white"
                                                style={{
                                                  background: t.primaryColor,
                                                }}
                                              >
                                                <Plus className="h-4 w-4" />
                                              </button>
                                            </div>
                                          ) : (
                                            <Button
                                              className="mt-2"
                                              size="sm"
                                              disabled={!p.available}
                                              onClick={() =>
                                                quickAdd(p, c.icon)
                                              }
                                              style={{
                                                background: t.primaryColor,
                                                color: "white",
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

          {/* =====================================================
          FOOTER
      ===================================================== */}

          <footer className="border-t bg-white/60 pt-10">
            <div className="container mx-auto grid gap-6 px-4 text-sm text-muted-foreground md:grid-cols-3">
              {/* BUSINESS */}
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

              {/* CONTACT */}
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Contact
                </h3>

                <div className="mt-3 space-y-2">
                  {t.whatsappNumber && (
                    <a
                      href={`https://wa.me/${t.whatsappNumber}`}
                      className="flex items-center gap-2 hover:underline"
                    >
                      <Phone className="h-4 w-4" />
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
                      <span className="grid h-4 w-4 place-items-center">
                        📧
                      </span>

                      {t.email}
                    </a>
                  )}
                </div>
              </div>

              {/* SOCIAL */}
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Follow
                </h3>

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

            {/* POWERED BY */}
            <div
              className="mt-8 border-t border-white/20 px-4 py-5 text-center"
              style={{
                backgroundColor: t.primaryColor,
              }}
            >
              <p className="text-xs text-white/80">
                🇮🇳 Made with <span className="text-red-300">❤️</span> in India
                <span className="mx-2 text-white/30">·</span>
                Powered by{" "}
                <a
                  href="https://indocia.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-white transition-opacity hover:opacity-80"
                >
                  Indocia
                </a>
              </p>

              <p className="mt-2 text-[10px] text-white/50">
                © {new Date().getFullYear()} Indocia · All rights reserved
              </p>
            </div>
          </footer>

          {/* =====================================================
          NO SCROLLBAR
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
        </>
      )}

      {/* =====================================================
          CART BAR
      ===================================================== */}

      {totalItems > 0 && (
        <motion.div
          initial={{
            y: 100,
          }}
          animate={{
            y: 0,
          }}
          className="fixed bottom-4 left-4 right-4 z-30 md:left-1/2 md:w-96 md:-translate-x-1/2"
        >
          <Link
            href={getTenantUrl(slug, "/cart")}
            onClick={() => {
              const orderStorageKey = slug
                ? `indocia-order-success-${String(slug)}`
                : null;

              if (orderStorageKey) {
                localStorage.removeItem(orderStorageKey);
              }
            }}
          >
            <div
              className="flex cursor-pointer items-center justify-between rounded-2xl px-5 py-3 text-white shadow-2xl"
              style={{
                background: t.primaryColor,
              }}
            >
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5" />

                <span className="font-semibold">
                  {totalItems} item
                  {totalItems !== 1 ? "s" : ""}
                </span>
              </div>

              <div className="font-bold">View cart →</div>
            </div>
          </Link>
        </motion.div>
      )}
    </div>
  );
}
