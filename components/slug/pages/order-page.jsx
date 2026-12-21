"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Plus, Minus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { badgeList } from "@/lib/business/badges";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { productLabelValueText } from "@/components/slug/common/product-label";
import SearchFilters from "@/components/slug/templates/classic/search-filters";

import { getTenantUrl } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";
import { toDisplayName } from "@/lib/core/display-name";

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

  /*
   * Whether to show a Veg/Non-Veg or Men/Women label is an industry-level
   * decision (with optional custom option names), not a hard-coded
   * template check. See lib/storefront/storefront-settings.js.
   */
  const productLabel = resolveProductLabel(t);

  const typeMode = productLabel.enabled ? productLabel.kind : null;

  const categories = data?.categories || [];
  const products = data?.products || [];

  /*
   * Cards open the product sheet rather than navigating. The `Link` is kept
   * underneath and only prevented, so a shared or middle-clicked URL still
   * resolves to the product page.
   */
  const { openProduct } = useStorefrontSession();

  const [q, setQ] = useState("");
  const [expandedCats, setExpandedCats] = useState({});
  const CATEGORY_LIMIT = 10;
  const router = useRouter();

  /*
   * Same one search bar as the classic template: the type filter
   * (veg / non-veg, men / women) and the categories are both multi-select and
   * sit behind its Filter button. Nothing chosen shows everything.
   */
  const [activeTypes, setActiveTypes] = useState([]);
  const toggleType = (value) =>
    setActiveTypes((current) =>
      current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value],
    );
  const [selectedCats, setSelectedCats] = useState([]);
  const toggleCat = (id) =>
    setSelectedCats((current) =>
      current.includes(id) ? current.filter((v) => v !== id) : [...current, id],
    );

  const filterConfig = typeMode
    ? {
        first: { value: productLabel.values[0], label: productLabel.labels[0] },
        second: {
          value: productLabel.values[1],
          label: productLabel.labels[1],
        },
      }
    : null;

  const primaryColor = t.primaryColor || "#111827";
  const readablePrimary = getReadableColor(primaryColor);

  /* =========================================================
     FILTER PRODUCTS
  ========================================================= */

  const filtered = {};

  const categoryCounts = {};

  categories.forEach((category) => {
    filtered[category.id] = [];
    categoryCounts[category.id] = 0;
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

    const productType = normalizeProductValue(product.diet, productLabel.kind);

    if (
      typeMode === "gender" &&
      activeTypes.length &&
      productType !== "unisex" &&
      !activeTypes.includes(productType)
    ) {
      return;
    }

    if (
      typeMode === "diet" &&
      activeTypes.length &&
      !activeTypes.includes(productType)
    ) {
      return;
    }

    const categoryId = product.categoryId || product.category?.id;

    /* Counts in the filter ignore the category selection itself. */
    if (categoryId in categoryCounts) categoryCounts[categoryId] += 1;

    if (selectedCats.length && !selectedCats.includes(categoryId)) {
      return;
    }

    if (filtered[categoryId]) {
      filtered[categoryId].push(product);
    }
  });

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

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <main className="min-h-screen bg-neutral-50 pb-32">
      <section className="mx-auto max-w-7xl px-3 md:px-4 py-12 md:py-16">
        <div className="mt-2 mb-2">
          <p
            className="text-sm font-bold uppercase tracking-[0.18em]"
            style={{
              color: getReadableTextColor(t.primaryColor || "#111827"),
            }}
          >
            {toDisplayName(t.name)}
          </p>

          <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
            {title}
          </h1>

          {t.tagline && (
            <p className="mt-4 max-w-2xl text-lg text-neutral-500">
              {toDisplayName(t.tagline)}
            </p>
          )}
        </div>
      </section>

      {/* =====================================================
          SEARCH + FILTERS (one bar, as in the classic template)
      ===================================================== */}

      <SearchFilters
        q={q}
        setQ={setQ}
        setActiveCat={() => {}}
        activeTypes={activeTypes}
        onToggleType={toggleType}
        onClearTypes={() => setActiveTypes([])}
        filterConfig={filterConfig}
        typeMode={typeMode}
        primaryColor={primaryColor}
        readablePrimary={readablePrimary}
        catalogCategories={categories}
        categoryCounts={categoryCounts}
        selectedCats={selectedCats}
        onToggleCat={toggleCat}
        onClearCats={() => setSelectedCats([])}
      />

      {/* =====================================================
          PRODUCTS
      ===================================================== */}

      <div className="mx-auto w-full max-w-7xl px-3 md:px-4 py-8 pb-32">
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
              const categoryProducts = filtered[category.id] || [];

              if (!categoryProducts.length) {
                return null;
              }

              const expanded = Boolean(expandedCats[category.id]);
              const visibleProducts = expanded
                ? categoryProducts
                : categoryProducts.slice(0, CATEGORY_LIMIT);

              return (
                <section
                  key={category.id}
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
                      {visibleProducts.map((product, index) => {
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
                          `/product/${productRef(product)}?cat=${encodeURIComponent(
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
                              className={`overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-sm transition-all duration-300 ${ !product.available ? "opacity-75" : "hover:-translate-y-[4px] hover:shadow-xl" }`}
                            >
                              <div className="grid h-full grid-cols-[125px_minmax(0,1fr)] items-center gap-3 p-[10px]">
                                {/* =================================================
                                        IMAGE
                                    ================================================= */}

                                <div
                                  className={`group relative block h-[120px] w-[120px] overflow-hidden rounded-xl bg-slate-100 p-1 ${ product.available ? "" : "cursor-not-allowed" }`}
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
                                          className={`h-full w-full object-contain ${ !product.available ? "grayscale" : "" }`}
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
                                        className={`image-fallback absolute inset-0 items-center justify-center bg-slate-100 text-4xl text-slate-400 ${ product.images?.[0] ? "hidden" : "flex" }`}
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

                                  {typeMode === "diet" && (
                                    <div className="absolute left-1 top-1 inline-flex items-center gap-2 rounded-lg bg-white/90 px-[0.15rem] py-[0.15rem] text-xs font-semibold text-slate-900 shadow-sm">
                                      <DietSymbol
                                        diet={normalizeProductValue(
                                          product.diet,
                                          productLabel.kind,
                                        )}
                                        title={productLabelValueText(
                                          t,
                                          product.diet,
                                        )}
                                      />
                                    </div>
                                  )}

                                  {/* GENDER */}

                                  {typeMode === "gender" && (
                                    <div className="absolute left-1 top-1 rounded-full bg-white/90 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-slate-700 shadow-sm">
                                      {productLabelValueText(t, product.diet)}
                                    </div>
                                  )}

                                  {/* BADGE */}

                                  {badgeList(product.badges).length > 0 &&
                                    product.available && (
                                      <span className="absolute bottom-1 left-1 rounded-full bg-amber-500 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm">
                                        {badgeList(product.badges).join(" · ")}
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
                                          className="mt-2 cursor-not-allowed border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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
                                            className="mt-2 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                            size="sm"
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
                                          className="mt-2 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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

                  {categoryProducts.length > CATEGORY_LIMIT && (
                    <div className="mt-4 flex justify-center">
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-xl"
                        onClick={() =>
                          setExpandedCats((prev) => ({
                            ...prev,
                            [category.id]: !prev[category.id],
                          }))
                        }
                      >
                        {expanded
                          ? "Show less"
                          : `Show more (${categoryProducts.length - visibleProducts.length} more)`}
                      </Button>
                    </div>
                  )}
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

                {(q || activeTypes.length > 0 || selectedCats.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQ("");
                      setActiveTypes([]);
                      setSelectedCats([]);
                    }}
                    className="mt-5 rounded-xl px-4 py-2 text-sm font-bold text-white"
                    style={{
                      backgroundColor: t.primaryColor || "#111827",
                      color: getReadableColor(t.primaryColor || "#111827"),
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
