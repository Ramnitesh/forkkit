"use client";

import { useMemo } from "react";
import Link from "next/link";
import { getTenantUrl } from "@/lib/navigation";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { getReadableTextColor } from "@/lib/utils";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { normalizeProductValue } from "@/lib/product-types";
import {
  LabelChips,
  filterByProductLabel,
  productLabelValueText,
} from "@/components/slug/common/product-label";

/* =========================================================
   PRODUCT
========================================================= */

function ThaliProduct({
  product,
  category,
  slug,
  accentColor,
  textColor,
  t,
  productLabel,
}) {
  /* The name opens the detail sheet; the link is kept as the deep-link path. */
  const { openProduct } = useStorefrontSession();

  const productUrl = getTenantUrl(
    slug,
    `/product/${product.id}?cat=${encodeURIComponent(category?.icon || "")}`,
  );

  return (
    <div
      className={[
        "relative min-w-0",
        !product.available ? "opacity-50" : "",
      ].join(" ")}
    >
      <div className="flex min-w-0 items-start gap-2">
        {/* DIET SYMBOL */}

        {/* PRODUCT LABEL */}

        {productLabel.enabled && productLabel.kind === "diet" && (
          <div className="shrink-0 pt-[2px]">
            <DietSymbol
              diet={normalizeProductValue(product?.diet, "diet")}
              title={productLabelValueText(t, product?.diet)}
            />
          </div>
        )}

        {productLabel.enabled && productLabel.kind === "gender" && (
          <span className="shrink-0 rounded-full bg-black/5 px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wide">
            {productLabelValueText(t, product?.diet)}
          </span>
        )}

        {/* PRODUCT NAME */}

        <div className="min-w-0 flex-1">
          <Link
            href={productUrl}
            onClick={(event) => {
              if (!product.available) {
                event.preventDefault();

                return;
              }

              event.preventDefault();

              openProduct({ productId: product.id, catIcon: category?.icon });
            }}
            className={[
              "block",
              "font-sans",
              "font-medium",
              "uppercase",
              "leading-[1.2]",
              "tracking-[0.01em]",
              "transition-opacity",
              "hover:opacity-70",
              "text-[clamp(9px,0.9vw,14px)]",
            ].join(" ")}
            style={{
              color: textColor,
            }}
          >
            {product.name}
          </Link>

          {/* DESCRIPTION */}

          {product.description && (
            <p
              className={[
                "mt-0.5",
                "leading-[1.3]",
                "text-[clamp(7px,0.68vw,11px)]",
              ].join(" ")}
              style={{
                color: textColor,
                opacity: 0.7,
              }}
            >
              {product.description}
            </p>
          )}
        </div>
      </div>

      {/* ACCENT COLOR SEPARATOR */}

      <div
        className="mt-2 border-b border-dashed"
        style={{
          borderColor: `${getReadableTextColor(accentColor, "#fffdf7")}90`,
        }}
      />
    </div>
  );
}

/* =========================================================
   CATEGORY
========================================================= */

function ThaliCategory({
  category,
  slug,
  primaryColor,
  accentColor,
  textColor,
  t,
  productLabel,
}) {
  const categoryProducts = category?.products || [];

  if (!categoryProducts.length) {
    return null;
  }

  return (
    <section className="relative">
      {/* CATEGORY HEADING */}

      <div className="relative mb-3 flex items-center">
        {/* PRIMARY COLOR BAR */}

        <span
          className="
            mr-2
            h-[clamp(18px,1.8vw,28px)]
            w-[clamp(4px,0.45vw,7px)]
            shrink-0
          "
          style={{
            background: primaryColor,
          }}
        />

        {/* ACCENT COLOR BACKGROUND */}

        <div
          className="
            absolute
            left-[clamp(8px,0.8vw,13px)]
            top-1/2
            h-[clamp(22px,2vw,32px)]
            w-[55%]
            max-w-[250px]
            -translate-y-1/2
            opacity-30
          "
          style={{
            background: accentColor,
            clipPath: "polygon(0 10%, 92% 0, 100% 50%, 90% 100%, 0 90%)",
          }}
        />

        {/* CATEGORY NAME */}

        <h2
          className="
            relative
            z-10
            font-sans
            font-extrabold
            uppercase
            leading-none
            tracking-wide
            text-[clamp(15px,1.5vw,23px)]
          "
          style={{
            color: getReadableTextColor(primaryColor, "#fffdf7"),
          }}
        >
          {category.icon ? `${category.icon} ` : ""}

          {category.name}
        </h2>
      </div>

      {/* PRODUCTS */}

      <div className="space-y-2.5">
        {categoryProducts.map((product) => (
          <ThaliProduct
            key={product.id}
            product={product}
            category={category}
            slug={slug}
            accentColor={accentColor}
            textColor={textColor}
            t={t}
            productLabel={productLabel}
          />
        ))}
      </div>
    </section>
  );
}

/* =========================================================
   MAIN THALI MODE
========================================================= */

export default function ThaliMode({ data, slug, dietFilter, setDietFilter }) {
  const t = data?.tenant || {};

  /* Industry-level decision (see lib/storefront-settings.js). */
  const productLabel = resolveProductLabel(t);

  /* =======================================================
     COLORS
  ======================================================= */

  const primaryColor = t?.primaryColor || "#e52b2f";

  const accentColor = t?.accentColor || "#ead9ca";

  const textColor = t?.textColor || "#353535";

  /* =======================================================
     DATA
  ======================================================= */

  const categories = Array.isArray(data?.categories) ? data.categories : [];

  const products = Array.isArray(data?.products) ? data.products : [];

  /* =======================================================
     CATEGORY PRODUCTS
  ======================================================= */

  const visibleCategories = useMemo(() => {
    const labelProducts = filterByProductLabel(t, products, dietFilter);

    return categories
      .map((category) => ({
        ...category,

        products: labelProducts.filter(
          (product) =>
            String(product.categoryId) === String(category.id) &&
            product.available !== false,
        ),
      }))
      .filter((category) => category.products.length > 0);
  }, [categories, products, dietFilter, t]);

  /* =======================================================
     TWO COLUMN SPLIT
  ======================================================= */

  const leftCategories = visibleCategories.filter(
    (_, index) => index % 2 === 0,
  );

  const rightCategories = visibleCategories.filter(
    (_, index) => index % 2 !== 0,
  );

  /* =======================================================
     TENANT DETAILS
  ======================================================= */

  const logo = t?.logo || t?.logoUrl || t?.brandLogo || "";

  const foodImage =
    t?.thaliImage || t?.menuImage || t?.bannerImage || t?.coverImage || "";

  const qrCode = t?.qrCode || t?.qrCodeUrl || "";

  const phone = t?.phone || t?.phoneNumber || t?.mobile || "";

  const address = t?.address || t?.fullAddress || "";

  const date = data?.menuDate || t?.menuDate || "";

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div
      className="min-h-screen overflow-hidden"
      style={{
        /*
         * KEEP SAME MENU MODE STYLE BACKGROUND
         */

        background:
          "linear-gradient(135deg,#e8ddcc 0%,#f8f2e8 50%,#e6d9c5 100%)",
      }}
    >
      <div
        className="
          container
          mx-auto
          px-[clamp(8px,1vw,16px)]
          py-[clamp(8px,1.2vw,20px)]
        "
      >
        <div className="relative">
          {/* PAGE SHADOW */}

          <div
            className="
              pointer-events-none
              absolute
              -bottom-4
              left-[clamp(8px,1vw,12px)]
              right-[clamp(8px,1vw,12px)]
              h-7
              rounded-full
              bg-black/20
              blur-lg
            "
          />

          {/* =================================================
              THALI PAPER PAGE
          ================================================= */}

          <div
            className="
              relative
              min-h-[680px]
              overflow-hidden
              rounded-2xl
              border
              border-[#d5c5ad]
              bg-[#fffdf7]
              shadow-[0_12px_35px_rgba(70,50,25,0.15)]
            "
          >
            {/* PAPER TEXTURE */}

            <div
              className="
                pointer-events-none
                absolute
                inset-0
                opacity-[0.14]
              "
              style={{
                backgroundImage:
                  "radial-gradient(#8f7b60 .55px,transparent .55px)",

                backgroundSize: "9px 9px",
              }}
            />

            {/* PAPER GRADIENT */}

            <div
              className="
                pointer-events-none
                absolute
                inset-0
                bg-gradient-to-br
                from-white/50
                via-transparent
                to-[#e7dccd]/30
              "
            />

            {/* LEFT BOOK SHADOW */}

            <div
              className="
                pointer-events-none
                absolute
                inset-y-0
                left-0
                w-[clamp(20px,2.5vw,45px)]
                bg-gradient-to-r
                from-black/[0.09]
                to-transparent
              "
            />

            {/* LEFT RED LINE */}

            <div
              className="
                pointer-events-none
                absolute
                inset-y-0
                left-[clamp(20px,2.5vw,45px)]
                w-px
                bg-red-200/75
              "
            />

            {/* =================================================
                ACCENT COLOR DECORATIONS
            ================================================= */}

            <div
              className="
                pointer-events-none
                absolute
                -left-24
                top-[35%]
                h-72
                w-72
                rounded-full
                opacity-[0.10]
              "
              style={{
                background: accentColor,
              }}
            />

            <div
              className="
                pointer-events-none
                absolute
                -right-28
                top-[50%]
                h-80
                w-80
                rounded-full
                opacity-[0.12]
              "
              style={{
                background: primaryColor,
              }}
            />

            {/* =================================================
                TOP RIGHT FOOD IMAGE
            ================================================= */}

            {foodImage && (
              <div
                className="
                  pointer-events-none
                  absolute
                  right-0
                  top-0
                  h-[clamp(150px,19vw,290px)]
                  w-[clamp(190px,30vw,430px)]
                  overflow-hidden
                  rounded-bl-[50%]
                "
              >
                <img
                  src={foodImage}
                  alt=""
                  className="
                    h-full
                    w-full
                    object-cover
                  "
                />

                <div
                  className="
                    absolute
                    inset-0
                  "
                  style={{
                    background:
                      "linear-gradient(90deg,#fffdf7 0%,transparent 55%)",
                  }}
                />
              </div>
            )}

            {/* =================================================
                CONTENT
            ================================================= */}

            <div
              className="
                relative
                z-10
                px-[clamp(30px,4vw,62px)]
                py-[clamp(18px,2.5vw,35px)]
              "
            >
              {/* =================================================
                  LOGO
              ================================================= */}

              <div
                className="
                  min-h-[clamp(75px,10vw,140px)]
                  max-w-[55%]
                "
              >
                {logo ? (
                  <div className="inline-flex bg-white/80 p-2">
                    <img
                      src={logo}
                      alt={t?.name || "Logo"}
                      className="
                        max-h-[clamp(42px,6vw,80px)]
                        w-auto
                        object-contain
                      "
                    />
                  </div>
                ) : (
                  <div
                    className="
                      font-sans
                      text-[clamp(14px,1.4vw,22px)]
                      font-extrabold
                      uppercase
                      tracking-wide
                    "
                    style={{
                      color: getReadableTextColor(primaryColor, "#fffdf7"),
                    }}
                  >
                    {t?.name || "THALI"}
                  </div>
                )}
              </div>

              {/* =================================================
                  MAIN HEADING
              ================================================= */}

              <div
                className="
                  mb-[clamp(15px,2vw,28px)]
                  max-w-[75%]
                "
              >
                <div
                  className="
                    font-sans
                    text-[clamp(10px,1vw,17px)]
                    font-extrabold
                    uppercase
                    tracking-wide
                  "
                  style={{
                    color: textColor,
                  }}
                >
                  {t?.thaliTopText || "Enjoy Unlimited Food With"}
                </div>

                {/* PRIMARY COLOR */}

                <h1
                  className="
                    mt-1
                    font-sans
                    text-[clamp(36px,6vw,82px)]
                    font-black
                    uppercase
                    leading-[0.9]
                    tracking-tight
                  "
                  style={{
                    color: getReadableTextColor(primaryColor, "#fffdf7"),
                  }}
                >
                  {t?.thaliTitle || t?.name || "THALI"}
                </h1>

                {/* ACCENT COLOR */}

                <div
                  className="
                    font-sans
                    text-[clamp(25px,4vw,55px)]
                    font-black
                    uppercase
                    leading-none
                  "
                  style={{
                    color: getReadableTextColor(accentColor, "#fffdf7"),
                    textShadow: `1px 1px 0 ${primaryColor}`,
                  }}
                >
                  {t?.thaliSubtitle || "THALI"}
                </div>
              </div>

              {/* =================================================
                  SPECIAL MENU BANNER
              ================================================= */}

              <div className="flex justify-center">
                <div
                  className="
                    px-5
                    py-2
                    text-center
                    font-sans
                    text-[clamp(13px,1.4vw,22px)]
                    font-extrabold
                    uppercase
                    tracking-wide
                  "
                  style={{
                    background: primaryColor,

                    color: accentColor,

                    border: `2px solid ${accentColor}`,
                  }}
                >
                  {t?.thaliMenuTitle || "Today's Special Menu"}
                </div>
              </div>

              {/* =================================================
                  LABEL FILTER
              ================================================= */}

              {productLabel.enabled && (
                <div className="mt-[clamp(14px,2vw,24px)] flex justify-center">
                  <LabelChips
                    t={t}
                    value={dietFilter}
                    onChange={setDietFilter}
                  />
                </div>
              )}

              {/* =================================================
                  MENU
              ================================================= */}

              <div
                className="
                  mt-[clamp(20px,3vw,38px)]
                  grid
                  grid-cols-1
                  gap-[clamp(25px,4vw,55px)]
                  md:grid-cols-2
                "
              >
                {/* LEFT COLUMN */}

                <div
                  className="
                    flex
                    flex-col
                    gap-[clamp(20px,2.5vw,38px)]
                  "
                >
                  {leftCategories.map((category) => (
                    <ThaliCategory
                      key={category.id}
                      category={category}
                      slug={slug}
                      primaryColor={primaryColor}
                      accentColor={accentColor}
                      textColor={textColor}
                      t={t}
                      productLabel={productLabel}
                    />
                  ))}
                </div>

                {/* RIGHT COLUMN */}

                <div
                  className="
                    flex
                    flex-col
                    gap-[clamp(20px,2.5vw,38px)]
                  "
                >
                  {rightCategories.map((category) => (
                    <ThaliCategory
                      key={category.id}
                      category={category}
                      slug={slug}
                      primaryColor={primaryColor}
                      accentColor={accentColor}
                      textColor={textColor}
                      t={t}
                      productLabel={productLabel}
                    />
                  ))}
                </div>
              </div>

              {/* =================================================
                  MENU NOTE
              ================================================= */}

              {(t?.thaliNote || t?.menuNote) && (
                <div className="mt-8 text-center">
                  <p
                    className="
                      font-medium
                      uppercase
                      tracking-wide
                      text-[clamp(9px,0.9vw,14px)]
                    "
                    style={{
                      color: textColor,
                    }}
                  >
                    {t?.thaliNote || t?.menuNote}
                  </p>
                </div>
              )}

              {/* =================================================
                  DECORATIVE ORDER NOW
                  NO PRODUCT BUTTONS
              ================================================= */}

              <div
                className="
                  mt-7
                  flex
                  justify-center
                "
              >
                <div
                  className="
                    rounded-full
                    px-8
                    py-3
                    font-sans
                    text-[clamp(15px,1.5vw,24px)]
                    font-black
                    uppercase
                    shadow-md
                  "
                  style={{
                    background: primaryColor,

                    color: accentColor,

                    border: `2px solid ${accentColor}`,
                  }}
                >
                  Order Now
                </div>
              </div>
            </div>

            {/* =================================================
                FOOTER
            ================================================= */}

            <footer
              className="
                relative
                z-10
                flex
                flex-col
                items-center
                justify-between
                gap-3
                border-t
                px-[clamp(18px,4vw,62px)]
                py-4
                text-center
                sm:flex-row
                sm:text-left
              "
              style={{
                background: `${accentColor}35`,

                borderColor: `${getReadableTextColor(primaryColor, "#fffdf7")}40`,
              }}
            >
              {/* PHONE + ADDRESS */}

              <div
                className="
                  flex
                  flex-wrap
                  items-center
                  justify-center
                  gap-3
                  sm:justify-start
                "
              >
                {phone && (
                  <a
                    href={`tel:${phone}`}
                    className="
                      font-sans
                      text-[clamp(15px,1.5vw,25px)]
                      font-black
                    "
                    style={{
                      color: getReadableTextColor(primaryColor, "#fffdf7"),
                    }}
                  >
                    ☎ {phone}
                  </a>
                )}

                {address && (
                  <span
                    className="
                      max-w-[600px]
                      text-[clamp(8px,0.75vw,12px)]
                    "
                    style={{
                      color: textColor,
                    }}
                  >
                    {address}
                  </span>
                )}
              </div>

              {/* DATE + QR */}

              <div
                className="
                  flex
                  items-center
                  gap-3
                "
              >
                {date && (
                  <span
                    className="
                      font-bold
                      text-[clamp(9px,0.8vw,13px)]
                    "
                    style={{
                      color: getReadableTextColor(primaryColor, "#fffdf7"),
                    }}
                  >
                    {date}
                  </span>
                )}

                {qrCode && (
                  <div
                    className="p-1"
                    style={{
                      background: accentColor,

                      border: `2px solid ${primaryColor}`,
                    }}
                  >
                    <img
                      src={qrCode}
                      alt="Scan to order"
                      className="
                        h-[clamp(48px,5vw,78px)]
                        w-[clamp(48px,5vw,78px)]
                        bg-white
                      "
                    />
                  </div>
                )}
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
