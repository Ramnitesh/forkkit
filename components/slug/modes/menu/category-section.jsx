"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Plus, Minus } from "lucide-react";
import { getTenantUrl } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import {
  useStorefrontSession,
} from "@/components/slug/common/storefront-session-provider";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { productLabelValueText } from "@/components/slug/common/product-label";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

/* =========================================================
   HELPERS
========================================================= */

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const getDiscountPercent = (product) => {
  if (!product?.discountPrice || !product?.price) {
    return null;
  }

  const discount = Math.round(
    100 - (Number(product.discountPrice) / Number(product.price)) * 100,
  );

  return discount > 0 ? discount : null;
};

/* =========================================================
   CATEGORY SECTION
========================================================= */

export function CategorySection({
  typeMode,
  productLabel,
  category,
  categoryIndex,
  slug,
  t,
  items,
  cartCounts,
  quickAdd,
  removeItem,
  updateQty,
}) {
  const products = category.products || [];

  const boxed = categoryIndex % 2 === 0;

  /* Product names open the detail sheet instead of navigating. */
  const { openProduct } = useStorefrontSession();

  return (
    <motion.section
      initial={{
        opacity: 0,
        y: 5,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        duration: 0.2,
      }}
      className={[
        "relative min-w-0",
        boxed
          ? [
              "rounded-none",
              "border-[clamp(1px,0.15vw,2px)]",
              "border-[#ead8c7]",
              "px-[clamp(5px,0.7vw,14px)]",
              "pb-[clamp(7px,0.8vw,15px)]",
              "pt-[clamp(6px,0.55vw,10px)]",
            ].join(" ")
          : ["px-[clamp(1px,0.1vw,3px)]", "pb-[clamp(6px,0.6vw,10px)]"].join(
              " ",
            ),
      ].join(" ")}
    >
      {/* CATEGORY TITLE */}

      <div className="relative mb-[clamp(7px,0.7vw,13px)]">
        <div
          className={[
            "absolute left-0 top-1/2",
            "h-[clamp(17px,1.5vw,25px)]",
            "-translate-y-1/2",
            "w-[72%]",
            "max-w-[240px]",
            "opacity-90",
          ].join(" ")}
          style={{
            background: t?.accentColor || "#ead9ca",
            clipPath: "polygon(0 8%, 92% 0, 100% 48%, 91% 90%, 3% 100%)",
          }}
        />

        <h3
          className={[
            "relative z-10 inline-block px-1",
            "font-serif font-medium",
            "leading-none tracking-wide",
            "text-[clamp(14px,1.4vw,21px)]",
          ].join(" ")}
          style={{
            fontFamily:
              '"Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive',
            color: getReadableColor(t?.accentColor || "#ead9ca"),
          }}
        >
          {category.icon ? `${category.icon} ` : ""}
          {category.name}
        </h3>
      </div>

      {/* PRODUCTS */}

      <div className="space-y-[clamp(7px,0.75vw,13px)]">
        {products.map((p) => {
          const discountPercent = getDiscountPercent(p);

          const qty = cartCounts?.[p.id] || 0;

          const requiresCustomization = Boolean(
            p.variants?.length || p.addons?.length || p.isEggOption,
          );

          const cartItem = items?.find(
            (item) =>
              item.productId === p.id &&
              !item.variantLabel &&
              !item.addons?.length,
          );

          const productUrl = getTenantUrl(
            slug,
            `/product/${productRef(p)}?cat=${encodeURIComponent(category.name || "")}`,
          );

          return (
            <div
              key={p.id}
              className={[
                "group relative min-w-0",
                !p.available ? "opacity-60" : "",
              ].join(" ")}
            >
              {/* PRODUCT HEADER */}

              <div className="flex min-w-0 items-start gap-[clamp(3px,0.4vw,6px)]">
                {typeMode === "diet" && (
                  <div className="pt-[1px]">
                    <DietSymbol
                      diet={normalizeProductValue(p?.diet, productLabel.kind)}
                      title={productLabelValueText(t, p?.diet)}
                    />
                  </div>
                )}

                {typeMode === "gender" && (
                  <span className="shrink-0 rounded-full bg-[#f3f3f3] px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wide text-[#353535]">
                    {productLabelValueText(t, p?.diet)}
                  </span>
                )}

                <Link
                  href={productUrl}
                  onClick={(event) => {
                    event.preventDefault();

                    openProduct({
                      productId: p.id,
                      catIcon: category.icon,
                    });
                  }}
                  className={[
                    "min-w-0 flex-1",
                    "font-sans font-medium uppercase",
                    "leading-[1.25]",
                    "tracking-[0.005em]",
                    "text-[#353535]",
                    "hover:underline",
                    "text-[clamp(8px,0.82vw,13px)]",
                  ].join(" ")}
                >
                  {p.name}
                </Link>

                <div
                  className={[
                    "ml-auto shrink-0",
                    "pl-[clamp(3px,0.4vw,6px)]",
                    "text-right",
                  ].join(" ")}
                >
                  <div
                    className={[
                      "whitespace-nowrap",
                      "font-sans font-medium text-[#303030]",
                      "text-[clamp(8px,0.82vw,13px)]",
                    ].join(" ")}
                  >
                    {inr(p.discountPrice || p.price)}
                  </div>

                  {p.discountPrice && discountPercent && (
                    <div
                      className={[
                        "mt-0.5 font-bold uppercase text-emerald-700",
                        "text-[clamp(5px,0.48vw,7px)]",
                      ].join(" ")}
                    >
                      {discountPercent}% off
                    </div>
                  )}
                </div>
              </div>

              <div className="flex w-full items-center justify-between gap-2">
                {/* DESCRIPTION */}
                <div className="min-w-0 flex-1">
                  {p.description && (
                    <div
                      className={[
                        "ml-[clamp(17px,1.6vw,23px)]",
                        "mt-0.5",
                        "leading-[1.3]",
                        "text-[#77736e]",
                        "text-[clamp(7px,0.68vw,11px)]",
                      ].join(" ")}
                    >
                      {p.description}
                    </div>
                  )}
                </div>

                {/* ACTION - ALWAYS RIGHT */}
                <div
                  className={[
                    "shrink-0",
                    "flex items-center justify-end gap-1",
                    "mt-[clamp(3px,0.35vw,6px)]",
                  ].join(" ")}
                >
                  {!p.available ? (
                    <span
                      className={[
                        "font-bold uppercase tracking-wider text-red-500",
                        "text-[clamp(6px,0.52vw,8px)]",
                      ].join(" ")}
                    >
                      Unavailable
                    </span>
                  ) : requiresCustomization ? (
                    <Link
                      href={productUrl}
                      onClick={(event) => {
                        event.preventDefault();

                        openProduct({
                          productId: p.id,
                          catIcon: category.icon,
                        });
                      }}
                    >
                      <Button
                        size="sm"
                        className={[
                          "rounded-md",
                          "h-[clamp(21px,1.75vw,25px)]",
                          "px-[clamp(5px,0.55vw,8px)]",
                          "text-[clamp(6px,0.52vw,8px)]",
                        ].join(" ")}
                        style={{
                          background: t.primaryColor,
                          color: getReadableColor(t.primaryColor),
                        }}
                      >
                        Customize
                      </Button>
                    </Link>
                  ) : qty > 0 ? (
                    <div
                      className={[
                        "flex overflow-hidden rounded-md border bg-white",
                        "h-[clamp(21px,1.75vw,25px)]",
                      ].join(" ")}
                      style={{
                        borderColor: getReadableTextColor(
                          t.primaryColor,
                          "#ffffff",
                        ),
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => {
                          if (!cartItem) {
                            return;
                          }

                          if (cartItem.qty > 1) {
                            updateQty(cartItem.lineId, cartItem.qty - 1);
                          } else {
                            removeItem(cartItem.lineId);
                          }
                        }}
                        className={[
                          "flex items-center justify-center",
                          "w-[clamp(20px,1.65vw,25px)]",
                          "hover:bg-neutral-100",
                        ].join(" ")}
                      >
                        <Minus
                          className={[
                            "h-[clamp(8px,0.7vw,10px)]",
                            "w-[clamp(8px,0.7vw,10px)]",
                          ].join(" ")}
                        />
                      </button>

                      <span
                        className={[
                          "flex items-center justify-center font-bold",
                          "w-[clamp(20px,1.65vw,25px)]",
                          "text-[clamp(7px,0.58vw,9px)]",
                        ].join(" ")}
                      >
                        {qty}
                      </span>

                      <button
                        type="button"
                        aria-label={`Add another ${p.name}`}
                        onClick={() => quickAdd(p, category.icon)}
                        className={[
                          "flex items-center justify-center",
                          "w-[clamp(20px,1.65vw,25px)]",
                        ].join(" ")}
                        style={{
                          background: t.primaryColor,
                          color: getReadableColor(t.primaryColor),
                        }}
                      >
                        <Plus
                          className={[
                            "h-[clamp(8px,0.7vw,10px)]",
                            "w-[clamp(8px,0.7vw,10px)]",
                          ].join(" ")}
                        />
                      </button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => quickAdd(p, category.icon)}
                      className={[
                        "rounded-md",
                        "h-[clamp(21px,1.75vw,25px)]",
                        "px-[clamp(5px,0.55vw,8px)]",
                        "text-[clamp(6px,0.52vw,8px)]",
                      ].join(" ")}
                      style={{
                        background: t.primaryColor,
                        color: getReadableColor(t.primaryColor),
                      }}
                    >
                      <Plus
                        className={[
                          "mr-0.5",
                          "h-[clamp(8px,0.65vw,10px)]",
                          "w-[clamp(8px,0.65vw,10px)]",
                        ].join(" ")}
                      />
                      Add
                    </Button>
                  )}
                </div>
              </div>

              <div
                className={[
                  "mt-[clamp(6px,0.65vw,10px)]",
                  "border-b border-dashed border-[#ded6cd]",
                ].join(" ")}
              />
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}

/* =========================================================
   MENU MODE
========================================================= */
