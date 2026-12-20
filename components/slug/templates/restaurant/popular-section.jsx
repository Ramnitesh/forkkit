"use client";

import Link from "next/link";
import { Card } from "@/components/ui/card";
import { SquareDot, ArrowRight } from "lucide-react";
import { getReadableTextColor } from "@/lib/utils";
import { getDiscountPercent, inr, useProductUrl } from "./restaurant-helpers";
import ProductAction from "./product-action";

/* The "Popular right now" cards above the menu. */
export default function PopularSection({
  slug,
  t,
  popularProducts,
  cartCounts,
  items,
  quickAdd,
  removeItem,
  updateQty,
}) {
  return (
    popularProducts.length > 0 && (
      <section className="mx-auto max-w-7xl px-3 pt-10 md:px-4">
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
    )
  );
}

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
  const productUrl = useProductUrl(slug);

  return (
    <Card className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <div className="flex gap-3 p-3">
        <Link
          href={productUrl(product)}
          className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-100 p-1"
        >
          {product.images?.[0] ? (
            <img
              src={product.images[0]}
              alt={product.name}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-3xl">
              🍽️
            </div>
          )}

          <span className="absolute left-2 top-2 rounded-lg bg-white/90 px-1 py-1 shadow-sm">
            <SquareDot
              className={`h-4 w-4 stroke-[4] ${diet === "nonveg" ? "text-red-500" : "text-green-500"}`}
            />
          </span>
        </Link>

        <div className="min-w-0 flex-1 py-1">
          <Link
            href={productUrl(product)}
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
