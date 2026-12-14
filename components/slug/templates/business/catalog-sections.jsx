"use client";

/* Featured products, categories and the photo gallery. */

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { productRef } from "@/lib/catalog/product-slug";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { ProductLabelMarker } from "@/components/slug/common/product-label";

export function BusinessCatalog({
  t,
  config,
  businessType,
  products,
  categories,
  featuredProducts,
  uniqueImages,
  tenantUrl,
  openProduct,
}) {
  return (
    <>
      {/* =====================================================
          FEATURED PRODUCTS
      ===================================================== */}
      {featuredProducts.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
          <div className="mb-8 flex items-end justify-between gap-4">
            <div>
              <p
                className="text-sm font-bold uppercase tracking-[0.18em]"
                style={{
                  color: t.primaryColor || "#111827",
                }}
              >
                {config.showcaseSubtitle}
              </p>

              <h2
                className="mt-2 text-3xl font-black tracking-tight md:text-5xl"
                style={{ color: getReadableColor(t.accentColor) }}
              >
                {config.showcaseTitle}
              </h2>
            </div>

            <Link
              href={tenantUrl(config.primaryPath)}
              className="hidden items-center gap-1 text-sm font-bold md:flex"
              style={{
                color: t.primaryColor || "#111827",
              }}
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
            {featuredProducts.map((product, index) => (
              <motion.div
                key={product.id}
                initial={{
                  opacity: 0,
                  y: 20,
                }}
                whileInView={{
                  opacity: 1,
                  y: 0,
                }}
                viewport={{
                  once: true,
                  amount: 0.2,
                }}
                transition={{
                  delay: index * 0.05,
                }}
              >
                <Link
                  href={tenantUrl(`/product/${productRef(product)}`)}
                  onClick={(event) => {
                    event.preventDefault();

                    openProduct({ productId: product.id });
                  }}
                  className="group block w-full text-left"
                >
                  <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-neutral-100 p-2">
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      loading="lazy"
                      className="h-full w-full object-contain"
                    />

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-4 pt-16">
                      <ProductLabelMarker
                        t={t}
                        value={product.diet}
                        className="mb-1.5"
                      />

                      <h3 className="line-clamp-2 font-bold text-white md:text-lg">
                        {product.name}
                      </h3>

                      {product.price && (
                        <p className="mt-1 text-sm font-semibold text-white/80">
                          ₹
                          {Number(
                            product.discountPrice || product.price,
                          ).toLocaleString("en-IN")}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>

          <div className="mt-6 md:hidden">
            <Link href={tenantUrl(config.primaryPath)}>
              <div
                className="flex items-center justify-center gap-2 rounded-2xl py-4 font-bold text-white"
                style={{
                  backgroundColor: t.primaryColor || "#111827",
                  color: getReadableColor(t.primaryColor || "#111827"),
                }}
              >
                {config.primaryAction}
                <ArrowRight className="h-4 w-4" />
              </div>
            </Link>
          </div>
        </section>
      )}
      {/* =====================================================
          CATEGORY SHOWCASE
      ===================================================== */}
      {categories.length > 0 && (
        <section className="bg-white py-20 md:py-28">
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="mb-10 text-center">
              <p
                className="text-sm font-bold uppercase tracking-[0.18em]"
                style={{
                  color: getReadableTextColor(t.primaryColor, "#ffffff"),
                }}
              >
                {config.categorySubtitle}
              </p>

              <h2 className="mt-2 text-3xl font-black md:text-5xl">
                {config.categoryTitle}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {categories.slice(0, 8).map((category, index) => {
                const categoryProducts = products.filter(
                  (p) => p.categoryId === category.id,
                );

                const categoryImage = categoryProducts.find(
                  (p) => p.images?.[0],
                )?.images?.[0];

                return (
                  <Link
                    key={category.id}
                    href={tenantUrl(
                      businessType === "salon" || businessType === "spa"
                        ? "/services"
                        : "/order",
                    )}
                  >
                    <motion.div
                      whileHover={{ y: -5 }}
                      className="group relative aspect-[4/3] overflow-hidden rounded-3xl bg-neutral-100 p-2"
                    >
                      {categoryImage ? (
                        <img
                          src={categoryImage}
                          alt={category.name}
                          loading="lazy"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-5xl">
                          {category.icon || "✨"}
                        </div>
                      )}

                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />

                      <div className="absolute bottom-0 left-0 right-0 p-4 text-white">
                        <div className="text-2xl">{category.icon || "✨"}</div>

                        <h3 className="mt-1 font-bold md:text-lg">
                          {category.name}
                        </h3>

                        <p className="text-xs text-white/70">
                          {categoryProducts.length}{" "}
                          {businessType === "salon" || businessType === "spa"
                            ? "services"
                            : "items"}
                        </p>
                      </div>
                    </motion.div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}
      {/* =====================================================
          IMAGE GALLERY
      ===================================================== */}
      {uniqueImages.length > 1 && (
        <section className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
          <div className="mb-10">
            <p
              className="text-sm font-bold uppercase tracking-[0.18em]"
              style={{
                color: t.primaryColor || "#111827",
              }}
            >
              Take a look
            </p>

            <h2
              className="mt-2 text-3xl font-black md:text-5xl"
              style={{ color: getReadableColor(t.accentColor) }}
            >
              Experience {t.name}
            </h2>
          </div>

          <div className="grid auto-rows-[180px] grid-cols-2 gap-3 md:auto-rows-[240px] md:grid-cols-4 md:gap-5">
            {uniqueImages.slice(0, 10).map((image, index) => {
              const featured = index === 0 || index === 5;

              return (
                <motion.div
                  key={`${image}-${index}`}
                  initial={{
                    opacity: 0,
                    scale: 0.96,
                  }}
                  whileInView={{
                    opacity: 1,
                    scale: 1,
                  }}
                  viewport={{
                    once: true,
                  }}
                  className={`overflow-hidden rounded-3xl bg-neutral-100 ${featured ? "col-span-2 row-span-2" : "col-span-1 row-span-1"}`}
                >
                  <img
                    src={image}
                    alt={`${t.name || "Business"} gallery ${index + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 hover:scale-105"
                  />
                </motion.div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
