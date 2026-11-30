"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

import { Star, Minus, Plus, ArrowLeft, ShoppingBag } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { toast } from "sonner";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { getReadableTextColor, getReadableColor } from "@/lib/utils";
import { badgeList } from "@/lib/badges";
import {
  resolveProductLabel,
  storefrontShowsVariantPriceDelta,
} from "@/lib/storefront-settings";
import { resolveProductMessage } from "@/lib/product-message";
import { normalizeProductValue } from "@/lib/product-types";
import { productLabelValueText } from "@/components/slug/common/product-label";
import {
  selectionFromVariantQuery,
  variantQueryFromSelection,
} from "@/lib/variant-query";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function ProductDetail({ initialData }) {
  const params = useParams();
  const router = useRouter();

  const slug = params?.slug;
  const id = params?.id;
  const cat = params?.cat;

  /*
   * Server-rendered payload keeps the product copy in the first HTML
   * response. The fetch below still runs to refresh variant state, but it no
   * longer gates the page behind a loading spinner for crawlers.
   */
  const [data, setData] = useState(initialData || null);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState("");

  const [imgIdx, setImgIdx] = useState(0);
  const [variantIdx, setVariantIdx] = useState({});
  const [selectedAddons, setSelectedAddons] = useState({});
  const [cakeMsg, setCakeMsg] = useState("");
  const [qty, setQty] = useState(1);

  const [imageErrors, setImageErrors] = useState({});

  /*
   * We don't use useSearchParams().
   *
   * This prevents the Next.js build/prerender error:
   *
   * "useSearchParams() should be wrapped in a suspense boundary"
   *
   * If the category icon is passed as ?cat=🍔,
   * read it directly from window after mount.
   */
  const [catIcon, setCatIcon] = useState(cat || "🍽️");

  const { addItem, setTenant } = useCart();

  useEffect(() => {
    if (slug && initialData) setTenant(slug);
  }, [slug, initialData, setTenant]);

  /* =========================================================
     LOAD PRODUCT
  ========================================================= */

  useEffect(() => {
    if (!slug || !id) return;

    let cancelled = false;

    async function loadProduct() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`/api/tenant/${slug}/product/${id}`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Failed to load product (${response.status})`);
        }

        const result = await response.json();

        if (cancelled) return;

        if (!result?.product) {
          throw new Error("Product not found");
        }

        setData(result);

        if (slug) {
          setTenant(slug);
        }

        const initialVariants = {};

        (result.product.variants || []).forEach((variant, index) => {
          const key = variant.id || `variant-${index}`;

          initialVariants[key] = 0;
        });

        const selectedFromUrl = selectionFromVariantQuery(
          window.location.search,
          result.product.variants || [],
        );

        setVariantIdx({
          ...initialVariants,
          ...(selectedFromUrl || {}),
        });
      } catch (err) {
        console.error("PRODUCT DETAIL:", err);

        if (!cancelled) {
          setError(err?.message || "Unable to load product");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadProduct();

    return () => {
      cancelled = true;
    };
  }, [slug, id, setTenant]);

  useEffect(() => {
    if (!data?.product || typeof window === "undefined") return;

    const value = variantQueryFromSelection(
      data.product.variants || [],
      variantIdx,
    );

    const url = new URL(window.location.href);
    const canonicalRef = data.product.slug || data.product.id;

    if (canonicalRef && canonicalRef !== id) {
      const parts = url.pathname.split("/");
      parts[parts.length - 1] = encodeURIComponent(canonicalRef);
      url.pathname = parts.join("/");
    }

    if (value) {
      url.searchParams.set("variant", value);
    } else {
      url.searchParams.delete("variant");
    }

    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [data, variantIdx, id]);

  /* =========================================================
     READ ?cat=... WITHOUT useSearchParams
  ========================================================= */

  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const params = new URLSearchParams(window.location.search);

      const value = params.get("cat");

      if (value) {
        setCatIcon(value);
      }
    } catch (err) {
      console.error("Failed to read category icon:", err);
    }
  }, []);

  /* =========================================================
     LOADING
  ========================================================= */

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-neutral-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-neutral-800" />

          <p className="text-sm text-muted-foreground">Loading product...</p>
        </div>
      </div>
    );
  }

  /* =========================================================
     ERROR
  ========================================================= */

  if (error || !data?.product) {
    return (
      <div className="grid min-h-screen place-items-center bg-neutral-50 px-4">
        <div className="text-center">
          <div className="text-5xl">🍽️</div>

          <h1 className="mt-4 text-xl font-bold">Product not found</h1>

          <p className="mt-2 text-sm text-muted-foreground">
            {error || "This product could not be loaded."}
          </p>

          <Button type="button" className="mt-5 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80" onClick={() => router.back()}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  const p = data.product;
  const t = data.tenant || {};

  /* =========================================================
     PRICING
  ========================================================= */

  const base = Number(p.discountPrice ?? p.price ?? 0);

  let variantDelta = 0;

  const variantLabels = [];

  (p.variants || []).forEach((variant, variantIndex) => {
    const key = variant.id || `variant-${variantIndex}`;

    const options = variant.options || [];

    const selectedIndex = variantIdx[key] ?? 0;

    const selectedOption = options[selectedIndex];

    if (selectedOption) {
      variantDelta += Number(selectedOption.priceDelta || 0);

      variantLabels.push(`${variant.name}: ${selectedOption.label}`);
    }
  });

  /* =========================================================
     ADDONS
  ========================================================= */

  const addonsPicked = (p.addons || []).filter((addon, addonIndex) => {
    const key = addon.id || `addon-${addonIndex}`;

    return !!selectedAddons[key];
  });

  const addonSum = addonsPicked.reduce(
    (sum, addon) => sum + Number(addon.price || 0),
    0,
  );

  const unitPrice = base + variantDelta + addonSum;

  const total = unitPrice * qty;

  /* =========================================================
     DIET / GENDER PRODUCT LABEL
  ========================================================= */

  /*
   * Markers are an industry-level decision with optional custom option
   * names (see lib/storefront-settings.js), not a hard-coded template
   * check.
   */
  const productLabel = resolveProductLabel(data?.tenant || {});

  const showVariantPriceDelta = storefrontShowsVariantPriceDelta(
    data?.tenant || {},
  );

  const productMessage = resolveProductMessage(data?.tenant || {});

  const diet = normalizeProductValue(p?.diet, productLabel.kind);

  const genderLabel = productLabelValueText(data?.tenant || {}, p?.diet);

  /* =========================================================
     ADD TO CART
  ========================================================= */

  const addToCart = () => {
    addItem({
      productId: p.id,

      name: p.name,

      image: p.images?.[0] || null,

      qty,

      unitPrice,

      variantLabel: variantLabels.join(" | ") || null,

      addons: addonsPicked.map((addon) => ({
        name: addon.name,
        price: Number(addon.price || 0),
      })),

      cakeMessage: cakeMsg.trim() || null,

      diet,

      catIcon: catIcon || "🍽️",
    });

    toast.success(`${p.name} added to cart`);

    /*
     * Return to the store menu after adding.
     *
     * The actual Back button above uses router.back()
     * so browser history is preserved.
     */
    router.back();
  };

  /* =========================================================
     IMAGE ERROR
  ========================================================= */

  const currentImage = p.images?.[imgIdx];

  const currentImageFailed = !!imageErrors[imgIdx];

  return (
    <div className="min-h-screen bg-neutral-50 pb-6">
      <div className="container mx-auto px-4 py-6">
        {/* =====================================================
            BACK
        ===================================================== */}

        <button
          type="button"
          onClick={() => router.back()}
          className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to menu
        </button>

        {/* =====================================================
            MAIN
        ===================================================== */}

        <div className="grid gap-8 md:grid-cols-2">
          {/* ===================================================
              IMAGE
          =================================================== */}

          <div>
            <motion.div
              className="relative aspect-square overflow-hidden rounded-2xl bg-white p-2 shadow"
              initial={{
                opacity: 0,
                y: 10,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
            >
              {currentImage && !currentImageFailed ? (
                <img
                  src={currentImage}
                  alt={p.name || "Product"}
                  className="h-full w-full object-contain"
                  onError={() => {
                    setImageErrors((previous) => ({
                      ...previous,
                      [imgIdx]: true,
                    }));
                  }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-5xl">
                  {catIcon || "🍽️"}
                </div>
              )}

              {/* =================================================
                  VEG / NON VEG
              ================================================= */}

              {productLabel.enabled &&
                productLabel.kind === "diet" &&
                diet !== "all" && (
                <div className="absolute left-2 top-2 inline-flex items-center gap-2 rounded-lg bg-white/90 px-1 py-1 text-xs font-semibold text-slate-900 shadow-sm backdrop-blur">
                  <DietSymbol
                    diet={diet}
                    title={productLabelValueText(data?.tenant || {}, diet)}
                  />
                </div>
              )}

              {productLabel.enabled && productLabel.kind === "gender" && (
                <div className="absolute left-2 top-2 inline-flex items-center gap-2 rounded-lg bg-white/90 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-700 shadow-sm backdrop-blur">
                  {genderLabel}
                </div>
              )}
            </motion.div>

            {/* ===================================================
                THUMBNAILS
            =================================================== */}

            {p.images?.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {p.images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => {
                      setImgIdx(index);

                      setImageErrors((previous) => ({
                        ...previous,
                        [index]: false,
                      }));
                    }}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-white ${ imgIdx === index ? "border-black" : "border-transparent" }`}
                  >
                    {!imageErrors[index] ? (
                      <img
                        src={image}
                        alt=""
                        className="h-full w-full object-contain"
                        onError={() => {
                          setImageErrors((previous) => ({
                            ...previous,
                            [index]: true,
                          }));
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-neutral-100 text-xl">
                        {catIcon || "🍽️"}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ===================================================
              PRODUCT DETAILS
          =================================================== */}

          <div>
            {/* =================================================
                BADGES
            ================================================= */}

            {badgeList(p.badges).length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {badgeList(p.badges).map((badge) => (
                  <Badge
                    key={badge}
                    style={{
                      background: t.primaryColor,
                      color: getReadableColor(t.primaryColor),
                    }}
                  >
                    {badge}
                  </Badge>
                ))}
              </div>
            )}

            {/* =================================================
                NAME
            ================================================= */}

            <h1 className="text-3xl font-black">{p.name}</h1>

            {/* =================================================
                RATING
            ================================================= */}

            {/* {p.rating && (
              <div className="mt-1 flex items-center gap-1 text-sm">
                <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" />
                {p.rating} rating
              </div>
            )} */}

            {/* =================================================
                DESCRIPTION
            ================================================= */}

            {p.description && (
              <p className="mt-3 text-muted-foreground">{p.description}</p>
            )}

            {/* =================================================
                BASE PRICE
            ================================================= */}

            <div className="mt-4 text-2xl font-bold">{inr(base)}</div>

            {/* =================================================
                VARIANTS
            ================================================= */}

            {(p.variants || []).map((variant, variantIndex) => {
              const key = variant.id || `variant-${variantIndex}`;

              const options = variant.options || [];

              const selectedIndex = variantIdx[key] ?? 0;

              return (
                <div key={key} className="mt-6">
                  <Label className="text-sm font-semibold">
                    {variant.name}
                  </Label>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {options.map((option, optionIndex) => (
                      <button
                        key={option.id || optionIndex}
                        type="button"
                        onClick={() =>
                          setVariantIdx((previous) => ({
                            ...previous,
                            [key]: optionIndex,
                          }))
                        }
                        className={`rounded-full border-2 px-4 py-2 text-sm transition ${ selectedIndex === optionIndex ? getReadableColor(t.primaryColor) : "bg-white text-neutral-500" }`}
                        style={
                          selectedIndex === optionIndex
                            ? {
                                background: t.primaryColor || "#111827",
                                borderColor: getReadableTextColor(
                                  t.primaryColor || "#111827",
                                  "#fafafa",
                                ),
                                color: getReadableColor(
                                  t.primaryColor || "#111827",
                                ),
                              }
                            : {
                                borderColor: "#D1D5DB",
                              }
                        }
                      >
                        {option.label}

                        {showVariantPriceDelta &&
                        optionIndex > 0 &&
                        Number(option.priceDelta || 0) !== 0
                          ? ` (+${inr(option.priceDelta)})`
                          : ""}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* =================================================
                ADDONS
            ================================================= */}

            {p.addons?.length > 0 && (
              <div className="mt-6">
                <Label className="text-sm font-semibold">Add-ons</Label>

                <div className="mt-2 space-y-2">
                  {p.addons.map((addon, addonIndex) => {
                    const key = addon.id || `addon-${addonIndex}`;

                    return (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center justify-between rounded-lg border bg-white p-3 hover:border-neutral-400"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={!!selectedAddons[key]}
                            onChange={(event) =>
                              setSelectedAddons((previous) => ({
                                ...previous,
                                [key]: event.target.checked,
                              }))
                            }
                          />

                          <span>{addon.name}</span>
                        </div>

                        <span className="text-sm font-medium">
                          +{inr(addon.price)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* =================================================
                OPTIONAL PRODUCT NOTE
            ================================================= */}

            {p.allowCakeMessage && (
              <div className="mt-6">
                <Label className="text-sm font-semibold">
                  {productMessage.label}
                </Label>

                <Textarea
                  value={cakeMsg}
                  onChange={(event) => setCakeMsg(event.target.value)}
                  placeholder={productMessage.placeholder}
                  maxLength={40}
                  className="mt-2"
                />

                <div className="mt-1 text-right text-xs text-muted-foreground">
                  {cakeMsg.length}/40
                </div>
              </div>
            )}

            {/* =================================================
                QUANTITY + ADD
            ================================================= */}

            <div className="mt-8 flex items-center gap-4">
              <div className="flex items-center gap-2 rounded-full border-2 px-2 py-1">
                <button
                  type="button"
                  onClick={() =>
                    setQty((previous) => Math.max(1, previous - 1))
                  }
                  className="h-8 w-8 rounded-full hover:bg-neutral-100"
                >
                  <Minus className="mx-auto h-4 w-4" />
                </button>

                <span className="w-6 text-center font-bold">{qty}</span>

                <button
                  type="button"
                  onClick={() => setQty((previous) => previous + 1)}
                  className="h-8 w-8 rounded-full hover:bg-neutral-100"
                >
                  <Plus className="mx-auto h-4 w-4" />
                </button>
              </div>

              <Button
                type="button"
                className="h-12 flex-1 text-base font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

                onClick={addToCart}
              >
                <ShoppingBag className="mr-2 h-5 w-5" />
                Add to cart - {inr(total)}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
