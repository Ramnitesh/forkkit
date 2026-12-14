"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Trash2, Minus, Plus } from "lucide-react";
import { getTenantUrl } from "@/lib/business/navigation";
import { productLabelValueText } from "@/components/slug/common/product-label";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { inr } from "./format";

export function OrderReview({
  brandSoftStyle,
  items,
  slug,
  brandColor,
  removeItem,
  openProduct,
  brokenImages,
  setBrokenImages,
  productLabel,
  tenant,
  isSalon,
  updateQty,
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          Order Review
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={brandSoftStyle}
          >
            {items.reduce((sum, i) => sum + Number(i.qty || 0), 0)}{" "}
            item
            {items.reduce((sum, i) => sum + Number(i.qty || 0), 0) ===
            1
              ? ""
              : "s"}
          </span>
        </h2>
        <Link
          href={slug ? getTenantUrl(slug, "/") : "/"}
          className="text-xs font-semibold hover:underline"
          style={{ color: brandColor }}
        >
          Edit cart
        </Link>
      </div>

      <div className="divide-y divide-slate-100">
        {items.map((i) => {
          const productId = i.productId || i.id;
          const catIcon = i.catIcon || "🍽️";

          return (
            <motion.div
              key={i.lineId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2 py-1.5"
            >
              {/* Left: delete button */}
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => removeItem(i.lineId)}
                className="flex-shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>

              {/* Center: image + name, click to open product details */}
              <button
                type="button"
                onClick={() => openProduct({ productId, catIcon })}
                className="flex min-w-0 flex-1 items-center gap-2 text-left transition hover:opacity-90"
                aria-label={`View ${i.name}`}
              >
                <div className="relative h-12 w-12 shrink-0 rounded-md border border-slate-200 bg-slate-100 p-1">
                  {!i.image || brokenImages[i.image] ? (
                    <div className="flex h-full w-full items-center justify-center text-xl">
                      {i.catIcon || "🍽️"}
                    </div>
                  ) : (
                    <img
                      src={i.image}
                      alt={i.name}
                      className="h-full w-full rounded-md object-contain"
                      onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [i.image]: true,
                          }))
                        }
                    />
                  )}
                  {productLabel.enabled &&
                    i.diet &&
                    i.diet !== "all" &&
                    (productLabel.kind === "gender" ? (
                      <div className="absolute left-1 top-1 rounded bg-white/90 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-700 shadow-sm">
                        {productLabelValueText(tenant, i.diet)}
                      </div>
                    ) : (
                      <div className="absolute left-1 top-1 inline-flex items-center rounded bg-white/90 p-[0.15rem] font-semibold text-slate-900 shadow-sm">
                        <DietSymbol
                          diet={normalizeProductValue(i.diet, "diet")}
                          title={productLabelValueText(tenant, i.diet)}
                        />
                      </div>
                    ))}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-xs leading-tight font-semibold text-slate-900">
                    {i.name}
                  </h3>
                  <div className="mt-0 text-[10px] text-slate-400">
                    {inr(i.unitPrice)} each
                  </div>
                  {(i.variantLabel || i.addons?.length > 0) && (
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {i.variantLabel && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                          {i.variantLabel}
                        </span>
                      )}
                      {i.addons?.length > 0 && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                          + {i.addons.map((a) => a.name).join(", ")}
                        </span>
                      )}
                    </div>
                  )}
                  {i.cakeMessage && !isSalon && (
                    <p className="mt-0.5 text-[10px] italic text-slate-500">
                      “{i.cakeMessage}”
                    </p>
                  )}
                </div>
              </button>

              {/* Right: quantity controls */}
              <div className="flex shrink-0 flex-col items-end gap-1">
                <div className="text-xs font-bold text-slate-900">
                  {inr(Number(i.unitPrice || 0) * Number(i.qty || 0))}
                </div>
                <div className="flex items-center gap-1">
                  <div className="flex items-center rounded-md border border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => updateQty(i.lineId, i.qty - 1)}
                      className="flex h-6 w-6 items-center justify-center text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-[11px] font-bold text-slate-900">
                      {i.qty}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => updateQty(i.lineId, i.qty + 1)}
                      className="flex h-6 w-6 items-center justify-center text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </article>
  );
}
