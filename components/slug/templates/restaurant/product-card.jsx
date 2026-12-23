"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronRight, SquareDot } from "lucide-react";
import { getDiscountPercent, inr, useProductUrl } from "./restaurant-helpers";
import ProductAction from "./product-action";

/* One dish on the menu. */
export default function RestaurantProductCard({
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
  const productUrl = useProductUrl(slug);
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
        className={`group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-all duration-300 ${!product.available ? "opacity-70" : "hover:-translate-y-1 hover:shadow-xl"}`}
      >
        <div className="grid grid-cols-[125px_minmax(0,1fr)] gap-3 p-3">
          {/* IMAGE */}

          <Link
            href={productUrl(product, category.icon)}
            className="relative h-[125px] w-[125px] overflow-hidden rounded-2xl bg-slate-100 p-1"
          >
            {product.images?.[0] ? (
              <img
                loading="lazy"
                src={product.images[0]}
                alt={product.name}
                className={`h-full w-full object-contain ${!product.available ? "grayscale" : ""}`}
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
              className={`restaurant-image-fallback absolute inset-0 items-center justify-center bg-slate-100 text-4xl ${product.images?.[0] ? "hidden" : "flex"}`}
            >
              {category.icon}
            </div>

            {/* DIET */}

            <span className="absolute left-2 top-2 flex rounded-md bg-white/95 p-0.5 shadow-sm">
              <SquareDot
                className={`h-4 w-4 stroke-[4] ${diet === "nonveg" ? "text-red-500" : "text-green-500"}`}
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
                  href={productUrl(product, category.icon)}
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
                <Link href={productUrl(product, category.icon)}>
                  <Button
                    size="sm"
                    className="h-8 shrink-0 gap-0 rounded-lg px-3 text-[11px] font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    Customize
                    <ChevronRight className="ml-1 h-3.5 w-3.5" />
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
