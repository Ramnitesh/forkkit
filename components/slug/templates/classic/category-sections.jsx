"use client";

import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus, Minus, ChevronRight } from "lucide-react";
import { getTenantUrl } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { badgeList } from "@/lib/business/badges";
import { detectServiceType, getDiscountPercent, inr } from "./classic-helpers";

/* One section of product cards for each visible category. */
export default function CategorySections({
  slug,
  catalogCategories,
  filtered,
  activeCat,
  catRefs,
  typeMode,
  productLabel,
  showProduct,
  items,
  cartCounts,
  quickAdd,
  removeItem,
  updateQty,
  primaryColor,
  readablePrimary,
}) {
  return catalogCategories.map((category) => {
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
  });
}
