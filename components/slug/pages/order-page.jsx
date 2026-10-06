"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import {
  Search,
  Plus,
  Minus,
  ChevronDown,
  Check,
  ChevronRight,
  ArrowLeft,
  CalendarDays,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { isServiceTemplate, normalizeProductType } from "@/lib/product-types";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

import { getTenantUrl } from "@/lib/navigation";
import { supportsBookings } from "@/lib/business-capabilities";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/* =========================================================
   DISCOUNT
========================================================= */

const getDiscountPercent = (product) => {
  if (!product.discountPrice || !product.price) {
    return null;
  }

  return Math.round(
    100 - (Number(product.discountPrice) / Number(product.price)) * 100,
  );
};

/* =========================================================
   ORDER PAGE
========================================================= */

export default function OrderPage({
  data,
  slug,

  /*
   * IMPORTANT
   *
   * `items` is the REAL cart array from useCart().
   * Do NOT use data.items here.
   */
  items = [],

  /*
   * Product ID -> total quantity
   */
  cartCounts = {},

  /*
   * Same cart handlers used by ClassicTemplate
   */
  quickAdd,
  removeItem,
  updateQty,
}) {
  const t = data?.tenant || {};
  const isSalon = isServiceTemplate(t.template);
  const canBook = supportsBookings(t.template);
  const categories = data?.categories || [];
  const products = data?.products || [];

  /*
   * Cards open the product sheet rather than navigating. The `Link` is kept
   * underneath and only prevented, so a shared or middle-clicked URL still
   * resolves to the product page.
   */
  const { openProduct } = useStorefrontSession();

  const [q, setQ] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [dietFilter, setDietFilter] = useState("all");
  const [mobileCategoryOpen, setMobileCategoryOpen] = useState(false);
  const router = useRouter();

  const catRefs = useRef({});

  /* =========================================================
     CART COUNT
  ========================================================= */

  const cartCount = Object.values(cartCounts).reduce(
    (sum, value) => sum + Number(value || 0),
    0,
  );

  /* =========================================================
     CART TOTAL
  ========================================================= */

  const cartTotal = products.reduce((sum, product) => {
    const qty = Number(cartCounts[product.id] || 0);

    const price = Number(product.discountPrice ?? product.price ?? 0);

    return sum + qty * price;
  }, 0);

  /* =========================================================
     FILTER PRODUCTS
  ========================================================= */

  const filtered = {};

  categories.forEach((category) => {
    filtered[category.id] = [];
  });

  products.forEach((product) => {
    const searchText = q.trim().toLowerCase();

    if (
      searchText &&
      !product.name?.toLowerCase().includes(searchText) &&
      !product.description?.toLowerCase().includes(searchText)
    ) {
      return;
    }

    const productType = normalizeProductType(product.diet, t.template);

    if (
      isSalon &&
      ["men", "women"].includes(dietFilter) &&
      productType !== dietFilter &&
      productType !== "unisex"
    ) {
      return;
    }

    if (
      !isSalon &&
      ["veg", "nonveg"].includes(dietFilter) &&
      productType !== dietFilter
    ) {
      return;
    }

    const categoryId = product.categoryId || product.category?.id;

    if (filtered[categoryId]) {
      filtered[categoryId].push(product);
    }
  });

  /* =========================================================
     ACTIVE CATEGORY
  ========================================================= */

  const activeCategory =
    activeCat === "all"
      ? {
          id: "all",
          name: "All categories",
          icon: "🍽️",
        }
      : categories.find((c) => c.id === activeCat) || {
          id: "all",
          name: "All categories",
          icon: "🍽️",
        };

  /* =========================================================
     CATEGORY SCROLL
  ========================================================= */

  const scrollToCat = (categoryId) => {
    setActiveCat(categoryId);
    setMobileCategoryOpen(false);

    if (categoryId === "all") {
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });

      return;
    }

    setTimeout(() => {
      catRefs.current[categoryId]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  /* =========================================================
     GET ACTUAL CART LINE

     IMPORTANT:
     Find the actual line using productId.
     We need lineId for updateQty/removeItem.
  ========================================================= */

  const getCartItem = (product) => {
    return items.find(
      (item) => item.productId === product.id && !item.variantLabel,
    );
  };

  /* =========================================================
     DECREASE PRODUCT

     EXACT SAME BEHAVIOUR AS CLASSIC TEMPLATE
  ========================================================= */

  const decreaseProduct = (product) => {
    const item = getCartItem(product);

    if (!item) {
      return;
    }

    const currentQty = Number(item.qty || 0);

    if (currentQty > 1) {
      updateQty?.(item.lineId, currentQty - 1);
    } else {
      removeItem?.(item.lineId);
    }
  };
  const title = "Our Products";

  const bookingLabel =
    t?.template === "bakery" || t?.template === "cafe"
      ? "Reserve Spot"
      : "Reserve Table";

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <main className="min-h-screen bg-neutral-50 pb-32">
      {/* =====================================================
          HERO
      ===================================================== */}
      <header className="sticky top-0 z-50 border-b bg-white/95 backdrop-blur md:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link
            href={getTenantUrl(slug, "")}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="h-5 w-5" />

            <span className="text-sm font-black">{t.name}</span>
          </Link>

          {canBook && (
            <Link
              href={getTenantUrl(slug, "/booking")}
              className="hidden items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white md:flex"
              style={{
                backgroundColor: t.primaryColor || "#111827",
                color: getReadableColor(t.primaryColor),
              }}
            >
              <CalendarDays className="h-4 w-4" />
              {bookingLabel}
            </Link>
          )}
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        <div className="mt-2 mb-2 flex items-end justify-between gap-2">
          <div>
            <p
              className="text-sm font-bold uppercase tracking-[0.18em]"
              style={{
                color: getReadableTextColor(t.primaryColor || "#111827"),
              }}
            >
              {t.name}
            </p>

            <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
              {title}
            </h1>

            {t.tagline && (
              <p className="mt-4 max-w-2xl text-lg text-neutral-500">
                {t.tagline}
              </p>
            )}
          </div>
          <div className="ml-auto shrink-0">
            <div
              className="
              relative
              flex
              h-8
              w-[118px]
              items-center
              overflow-hidden
              rounded-full
              border
              border-neutral-200
              bg-neutral-100
              p-1
              shadow-inner
            "
            >
              <div
                className="
                absolute
                bottom-1
                top-1
                w-[36px]
                rounded-full
                bg-white
                shadow-[0_2px_8px_rgba(0,0,0,0.15)]
                transition-all
                duration-300
              "
                style={{
                  left:
                    dietFilter === "all"
                      ? "4px"
                      : dietFilter === (isSalon ? "men" : "veg")
                        ? "41px"
                        : "80px",
                }}
              />

              <button
                type="button"
                onClick={() => setDietFilter("all")}
                className="
                relative
                z-10
                flex
                h-full
                flex-1
                items-center
                justify-center
                text-[11px]
                font-semibold
                active:scale-90
              "
                style={{
                  color:
                    dietFilter === "all"
                      ? getReadableTextColor(t.primaryColor || "#111827")
                      : "#737373",
                }}
              >
                All
              </button>

              {isSalon ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDietFilter("men")}
                    className="relative z-10 flex h-full flex-1 items-center justify-center text-[11px] font-semibold active:scale-90"
                  >
                    Men
                  </button>
                  <button
                    type="button"
                    onClick={() => setDietFilter("women")}
                    className="relative z-10 flex h-full flex-1 items-center justify-center text-[11px] font-semibold active:scale-90"
                  >
                    Women
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setDietFilter("veg")}
                    className="relative z-10 flex h-full flex-1 items-center justify-center active:scale-90"
                    aria-label="Vegetarian"
                  >
                    <DietSymbol diet="veg" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDietFilter("nonveg")}
                    className="relative z-10 flex h-full flex-1 items-center justify-center active:scale-90"
                    aria-label="Non-vegetarian"
                  >
                    <DietSymbol diet="nonveg" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          SEARCH
      ===================================================== */}

      <div className="container relative z-10 max-w-6xl -mt-6 px-4">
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

      {categories.length > 0 && (
        <div className="sticky top-0 z-20 mt-6 border-b bg-white/90 backdrop-blur md:top-14">
          <div className="container max-w-6xl px-4 py-2">
            {/* =================================================
                MOBILE
            ================================================= */}

            <div className="relative md:hidden">
              <button
                type="button"
                onClick={() => setMobileCategoryOpen((previous) => !previous)}
                className="flex w-full items-center justify-between rounded-xl border bg-white px-4 py-3 text-sm font-semibold shadow-sm"
                style={{
                  borderColor: mobileCategoryOpen
                    ? getReadableColor(t.primaryColor || "#111827")
                    : "#e5e7eb",
                  backgroundColor: t.primaryColor || "#111827",
                }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-lg">{activeCategory.icon}</span>

                  <span
                    className="truncate"
                    style={{
                      color: getReadableColor(t.primaryColor || "#111827"),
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
                    color: getReadableColor(t.primaryColor || "#111827"),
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
                    className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border bg-white p-2 shadow-2xl"
                  >
                    {/* ALL */}

                    <button
                      type="button"
                      onClick={() => scrollToCat("all")}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm ${
                        activeCat === "all"
                          ? "font-semibold"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                      style={
                        activeCat === "all"
                          ? {
                              backgroundColor: `${
                                t.primaryColor || "#111827"
                              }12`,
                              color: getReadableColor(
                                `${t.primaryColor || "#111827"}12`,
                              ),
                            }
                          : undefined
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
                            backgroundColor: t.primaryColor || "#111827",
                            color: getReadableColor(
                              t.primaryColor || "#111827",
                            ),
                          }}
                        />
                      )}
                    </button>

                    {/* CATEGORIES */}

                    {categories.map((category) => (
                      <button
                        type="button"
                        key={category.id}
                        onClick={() => scrollToCat(category.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm ${
                          activeCat === category.id
                            ? "font-semibold"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                        style={
                          activeCat === category.id
                            ? {
                                backgroundColor: `${
                                  t.primaryColor || "#111827"
                                }12`,
                                color: getReadableColor(
                                  `${t.primaryColor || "#111827"}12`,
                                ),
                              }
                            : undefined
                        }
                      >
                        <span className="flex items-center gap-3">
                          <span className="text-lg">{category.icon}</span>

                          <span>{category.name}</span>
                        </span>

                        {activeCat === category.id && (
                          <Check
                            className="h-4 w-4"
                            style={{
                              backgroundColor: t.primaryColor || "#111827",
                              color: getReadableColor(
                                t.primaryColor || "#111827",
                              ),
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
                DESKTOP
            ================================================= */}

            <div className="hidden items-center gap-2 overflow-x-auto py-1 no-scrollbar md:flex">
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
                        background: t.primaryColor || "#111827",
                        color: getReadableColor(t.primaryColor || "#111827"),
                      }
                    : undefined
                }
              >
                🍽️ All
              </button>

              {categories.map((category) => (
                <button
                  type="button"
                  key={category.id}
                  onClick={() => scrollToCat(category.id)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${
                    activeCat === category.id
                      ? "text-white shadow"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                  style={
                    activeCat === category.id
                      ? {
                          background: t.primaryColor || "#111827",
                          color: getReadableColor(t.primaryColor || "#111827"),
                        }
                      : undefined
                  }
                >
                  <span className="mr-1">{category.icon}</span>

                  {category.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          PRODUCTS
      ===================================================== */}

      <div className="container max-w-6xl px-4 py-8 pb-32">
        {products.length === 0 ? (
          <div className="rounded-3xl bg-white px-6 py-16 text-center shadow-sm">
            <div className="text-4xl">🍽️</div>

            <h2 className="mt-4 text-xl font-black">Menu is empty</h2>

            <p className="mt-2 text-sm text-neutral-500">
              No products are available right now.
            </p>
          </div>
        ) : (
          <>
            {categories.map((category) => {
              if (activeCat !== "all" && activeCat !== category.id) {
                return null;
              }

              const categoryProducts = filtered[category.id] || [];

              if (!categoryProducts.length) {
                return null;
              }

              return (
                <section
                  key={category.id}
                  ref={(element) => {
                    catRefs.current[category.id] = element;
                  }}
                  className="mb-10 scroll-mt-24"
                >
                  {/* CATEGORY TITLE */}

                  <h2 className="mb-4 flex items-center gap-2 text-2xl font-bold">
                    <span>{category.icon}</span>

                    {category.name}
                  </h2>

                  {/* PRODUCT GRID */}

                  <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                    <AnimatePresence>
                      {categoryProducts.map((product, index) => {
                        const discountPercent = getDiscountPercent(product);

                        /*
                         * Quantity comes from
                         * the same cartCounts
                         * generated in OrderRoute.
                         */
                        const qty = Number(cartCounts[product.id] || 0);

                        const hasCustomization = Boolean(
                          product.variants?.length ||
                          product.addons?.length ||
                          product.isEggOption,
                        );

                        const productUrl = getTenantUrl(
                          slug,
                          `/product/${product.id}?cat=${encodeURIComponent(
                            category.icon || "",
                          )}`,
                        );

                        return (
                          <motion.div
                            key={product.id}
                            initial={{
                              opacity: 0,
                              y: 12,
                            }}
                            animate={{
                              opacity: 1,
                              y: 0,
                            }}
                            exit={{
                              opacity: 0,
                              y: -8,
                            }}
                            transition={{
                              delay: 0.03 * index,
                            }}
                          >
                            <Card
                              className={`overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-sm transition-all duration-300 ${
                                !product.available
                                  ? "opacity-75"
                                  : "hover:-translate-y-[4px] hover:shadow-xl"
                              }`}
                            >
                              <div className="grid h-full grid-cols-[125px_minmax(0,1fr)] items-center gap-3 p-[10px]">
                                {/* =================================================
                                        IMAGE
                                    ================================================= */}

                                <div
                                  className={`group relative block h-[120px] w-[120px] overflow-hidden rounded-xl bg-slate-100 ${
                                    product.available
                                      ? "transition duration-300 hover:scale-[1.03]"
                                      : "cursor-not-allowed"
                                  }`}
                                >
                                  <Link
                                    href={product.available ? productUrl : "#"}
                                    onClick={(event) => {
                                      if (!product.available) {
                                        event.preventDefault();

                                        return;
                                      }

                                      event.preventDefault();

                                      openProduct({
                                        productId: product.id,
                                        catIcon: category.icon,
                                      });
                                    }}
                                  >
                                    <div className="relative h-full w-full">
                                      {product.images?.[0] ? (
                                        <img
                                          loading="lazy"
                                          src={product.images[0]}
                                          alt={product.name}
                                          className={`h-full w-full object-cover ${
                                            !product.available
                                              ? "grayscale"
                                              : ""
                                          }`}
                                          onError={(event) => {
                                            event.currentTarget.style.display =
                                              "none";

                                            const fallback =
                                              event.currentTarget.parentElement?.querySelector(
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
                                          product.images?.[0]
                                            ? "hidden"
                                            : "flex"
                                        }`}
                                      >
                                        {category.icon || "🍽️"}
                                      </div>
                                    </div>
                                  </Link>

                                  {/* UNAVAILABLE */}

                                  {!product.available && (
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                                      <span className="rounded-full bg-white px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-800 shadow-lg">
                                        Unavailable
                                      </span>
                                    </div>
                                  )}

                                  {/* DIET */}

                                  <div className="absolute left-1 top-1 inline-flex items-center gap-2 rounded-lg bg-white/90 px-[0.15rem] py-[0.15rem] text-xs font-semibold text-slate-900 shadow-sm">
                                    <DietSymbol diet={product.diet || "veg"} />
                                  </div>

                                  {/* BADGE */}

                                  {product.badges &&
                                    product.badges !== "" &&
                                    product.available && (
                                      <span className="absolute bottom-1 left-1 rounded-full bg-amber-500 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm">
                                        {product.badges}
                                      </span>
                                    )}
                                </div>

                                {/* =================================================
                                        DETAILS
                                    ================================================= */}

                                <div className="flex h-full flex-col justify-center gap-3">
                                  <div>
                                    {/* NAME */}

                                    <div className="flex items-start justify-between gap-3">
                                      {product.available ? (
                                        <Link
                                          href={productUrl}
                                          onClick={(event) => {
                                            event.preventDefault();

                                            openProduct({
                                              productId: product.id,
                                              catIcon: category.icon,
                                            });
                                          }}
                                          className="min-w-0 line-clamp-2 text-[15px] font-semibold leading-[1.3] text-slate-900 hover:underline"
                                        >
                                          {product.name}
                                        </Link>
                                      ) : (
                                        <span className="min-w-0 line-clamp-2 text-[15px] font-semibold leading-[1.3] text-slate-500">
                                          {product.name}
                                        </span>
                                      )}
                                    </div>

                                    {/* DESCRIPTION */}

                                    {product.description && (
                                      <p className="line-clamp-2 text-[15px] leading-6 text-slate-500">
                                        {product.description}
                                      </p>
                                    )}

                                    {/* PRICE + ACTION */}

                                    <div className="flex flex-col justify-between sm:flex-row">
                                      {/* PRICE */}

                                      <div className="flex flex-row items-center gap-2 sm:flex-col sm:items-start sm:gap-2">
                                        <div className="text-[15px] font-bold text-slate-900">
                                          {inr(
                                            product.discountPrice ||
                                              product.price,
                                          )}
                                        </div>

                                        {product.discountPrice &&
                                          discountPercent && (
                                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm">
                                              {discountPercent}% OFF
                                            </span>
                                          )}
                                      </div>

                                      {/* ACTION */}

                                      {!product.available ? (
                                        <Button
                                          className="mt-2 cursor-not-allowed"
                                          size="sm"
                                          disabled
                                        >
                                          Unavailable
                                        </Button>
                                      ) : hasCustomization ? (
                                        <Link
                                          href={productUrl}
                                          onClick={(event) => {
                                            event.preventDefault();

                                            openProduct({
                                              productId: product.id,
                                              catIcon: category.icon,
                                            });
                                          }}
                                        >
                                          <Button
                                            className="mt-2 w-full"
                                            size="sm"
                                            style={{
                                              background:
                                                t.primaryColor || "#111827",
                                              color: getReadableColor(
                                                t.primaryColor || "#111827",
                                              ),
                                            }}
                                          >
                                            Customize →
                                          </Button>
                                        </Link>
                                      ) : qty > 0 ? (
                                        /* =================================================
                                                CART CONTROL

                                                EXACTLY LIKE CLASSIC TEMPLATE
                                            ================================================= */

                                        <div
                                          className="mt-2 flex h-8 overflow-hidden rounded-lg border md:w-1/2"
                                          style={{
                                            borderColor:
                                              t.primaryColor || "#111827",
                                            color: getReadableColor(
                                              t.primaryColor || "#111827",
                                            ),
                                          }}
                                        >
                                          {/* MINUS */}

                                          <button
                                            type="button"
                                            onClick={() =>
                                              decreaseProduct(product)
                                            }
                                            className="flex h-full w-1/3 items-center justify-center hover:bg-neutral-100"
                                          >
                                            <Minus className="h-4 w-4" />
                                          </button>

                                          {/* QTY */}

                                          <span className="flex h-full min-w-8 w-1/3 items-center justify-center px-1 text-sm font-bold">
                                            {qty}
                                          </span>

                                          {/* PLUS */}

                                          <button
                                            type="button"
                                            onClick={() =>
                                              quickAdd?.(product, category.icon)
                                            }
                                            className="flex h-full w-1/3 items-center justify-center text-white"
                                            style={{
                                              background:
                                                t.primaryColor || "#111827",
                                              color: getReadableColor(
                                                t.primaryColor || "#111827",
                                              ),
                                            }}
                                          >
                                            <Plus className="h-4 w-4" />
                                          </button>
                                        </div>
                                      ) : (
                                        /* ADD */

                                        <Button
                                          className="mt-2"
                                          size="sm"
                                          onClick={() =>
                                            quickAdd?.(product, category.icon)
                                          }
                                          style={{
                                            background:
                                              t.primaryColor || "#111827",
                                            color: getReadableColor(
                                              t.primaryColor || "#111827",
                                            ),
                                          }}
                                        >
                                          <Plus className="mr-1 h-4 w-4" />
                                          Add
                                        </Button>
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

            {/* =====================================================
                EMPTY SEARCH
            ===================================================== */}

            {categories.every(
              (category) => !(filtered[category.id] || []).length,
            ) && (
              <div className="rounded-3xl bg-white px-6 py-16 text-center shadow-sm">
                <div className="text-4xl">🔎</div>

                <h2 className="mt-4 text-xl font-black">Nothing found</h2>

                <p className="mt-2 text-sm text-neutral-500">
                  Try another search or category.
                </p>

                {(q || dietFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setQ("");
                      setDietFilter("all");
                    }}
                    className="mt-5 rounded-xl px-4 py-2 text-sm font-bold text-white"
                    style={{
                      backgroundColor: t.primaryColor || "#111827",
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* =====================================================
          FIXED CART BAR
      ===================================================== */}

      <AnimatePresence>
        {cartCount > 0 && (
          <motion.div
            initial={{
              opacity: 0,
              y: 30,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              y: 30,
            }}
            className="fixed bottom-4 left-4 right-4 z-50"
          >
            <Link href={getTenantUrl(slug, "/cart")}>
              <div
                className="mx-auto flex max-w-2xl items-center justify-between rounded-2xl px-5 py-4 text-white shadow-2xl"
                style={{
                  backgroundColor: t.primaryColor || "#111827",
                  color: getReadableColor(t.primaryColor),
                }}
              >
                <div>
                  <div
                    className="text-sm font-bold"
                    style={{
                      color: getReadableColor(t.primaryColor),
                    }}
                  >
                    {cartCount} {cartCount === 1 ? "item" : "items"}
                  </div>

                  <div
                    className="text-xs text-white/70"
                    style={{
                      color: getReadableColor(t.primaryColor),
                    }}
                  >
                    {inr(cartTotal)}
                  </div>
                </div>

                <div
                  className="flex items-center gap-2 font-black"
                  style={{
                    color: getReadableColor(t.primaryColor),
                  }}
                >
                  View Cart
                  <ChevronRight
                    className="h-5 w-5"
                    style={{
                      color: getReadableColor(t.primaryColor),
                    }}
                  />
                </div>
              </div>
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================
          SCROLLBAR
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
