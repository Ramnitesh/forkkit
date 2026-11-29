"use client";

import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";

import { Loader2, Minus, Plus, ShoppingBag } from "lucide-react";

import { toast } from "sonner";

import { useCart } from "@/lib/cart-store";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { badgeList } from "@/lib/badges";
import {
  resolveProductLabel,
  storefrontShowsVariantPriceDelta,
} from "@/lib/storefront-settings";
import { resolveProductMessage } from "@/lib/product-message";
import { normalizeProductValue } from "@/lib/product-types";
import { productLabelValueText } from "@/components/slug/common/product-label";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * The product detail, as a bottom sheet.
 *
 * This used to be a whole page, and tapping a card navigated to it. That cost
 * a scroll position, a back-button round trip, and a fresh route fetch to read
 * one product that the listing had already described. Everything below is
 * ported from `app/t/[slug]/product/[id]/page.js`; that route stays as the
 * deep link for a shared or bookmarked product URL, which is also the only way
 * to reach this with JavaScript switched off.
 *
 * The category icon arrives as a prop rather than as a `?cat=` query
 * parameter: every caller already has it in scope, and reading it back out of
 * `window.location` meant the value could not be passed through a component
 * that was not the one building the link.
 */
export default function ProductDetailSheet({ slug, product, onOpenChange }) {
  const open = Boolean(product?.productId);

  const { addItem, setTenant } = useCart();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [imgIdx, setImgIdx] = useState(0);
  const [variantIdx, setVariantIdx] = useState({});
  const [selectedAddons, setSelectedAddons] = useState({});
  const [cakeMsg, setCakeMsg] = useState("");
  const [qty, setQty] = useState(1);

  const [imageErrors, setImageErrors] = useState({});

  /* =========================================================
     LOAD PRODUCT
     ========================================================= */

  useEffect(() => {
    if (!slug || !product?.productId) {
      setData(null);

      return;
    }

    let cancelled = false;

    async function loadProduct() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `/api/tenant/${encodeURIComponent(slug)}/product/${encodeURIComponent(
            product.productId,
          )}`,
          { cache: "no-store" },
        );

        if (!response.ok) {
          throw new Error(`Failed to load product (${response.status})`);
        }

        const result = await response.json();

        if (cancelled) return;

        if (!result?.product) {
          throw new Error("Product not found");
        }

        setData(result);

        /*
         * Same call the product page used to make. The cart store keys its
         * contents by tenant, and this sheet is reachable from listing pages
         * that never set it, so without this an item could be added against
         * whichever store was last visited.
         */
        setTenant(slug);

        const initialVariants = {};

        (result.product.variants || []).forEach((variant, index) => {
          initialVariants[variant.id || `variant-${index}`] = 0;
        });

        setVariantIdx(initialVariants);
      } catch (loadError) {
        console.error("PRODUCT SHEET:", loadError);

        if (!cancelled) {
          setError(loadError?.message || "Unable to load product");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProduct();

    return () => {
      cancelled = true;
    };
  }, [slug, product?.productId, setTenant]);

  /*
   * A sheet is reused between products, so every choice made about the last one
   * has to be cleared or the next product opens showing its predecessor's
   * variant, quantity and half-written cake message.
   */
  useEffect(() => {
    if (!product?.productId) return;

    setData(null);
    setError("");
    setImgIdx(0);
    setVariantIdx({});
    setSelectedAddons({});
    setCakeMsg("");
    setQty(1);
    setImageErrors({});
  }, [product?.productId]);

  /* =========================================================
     PRICING
     ========================================================= */

  const p = data?.product;

  const t = data?.tenant || {};

  /*
   * Veg/Non-Veg markers apply to food businesses, Men/Women to beauty
   * businesses, and neither to shops/hotels. Resolved per industry (with
   * a business override) rather than a hard-coded template check.
   */
  const productLabel = resolveProductLabel(t);

  const showVariantPriceDelta = storefrontShowsVariantPriceDelta(t);

  const productMessage = resolveProductMessage(t);

  const base = Number(p?.discountPrice ?? p?.price ?? 0);

  const variantLabels = [];

  let variantDelta = 0;

  (p?.variants || []).forEach((variant, variantIndex) => {
    const key = variant.id || `variant-${variantIndex}`;

    const selectedOption = (variant.options || [])[variantIdx[key] ?? 0];

    if (!selectedOption) return;

    variantDelta += Number(selectedOption.priceDelta || 0);

    variantLabels.push(`${variant.name}: ${selectedOption.label}`);
  });

  const addonsPicked = (p?.addons || []).filter(
    (addon, addonIndex) => !!selectedAddons[addon.id || `addon-${addonIndex}`],
  );

  const addonSum = addonsPicked.reduce(
    (sum, addon) => sum + Number(addon.price || 0),
    0,
  );

  const unitPrice = base + variantDelta + addonSum;

  const total = unitPrice * qty;

  const diet = normalizeProductValue(p?.diet, productLabel.kind);

  /* Men / Women / Unisex label for a gender-labelled store. */
  const genderLabel = productLabelValueText(t, p?.diet);

  /*
   * Retail stock. A null/undefined count means the product isn't tracked
   * (food, services), so it stays orderable; 0 means sold out. `soldOut`
   * merges the manual "unavailable" flag with the stock count so the button
   * can never add more than what's left.
   */
  const trackStock = p?.stockQty !== null && p?.stockQty !== undefined;

  const stockCount = trackStock ? Number(p.stockQty) : null;

  const outOfStock = trackStock && stockCount <= 0;

  const soldOut = !p?.available || outOfStock;

  const maxQty = trackStock && stockCount > 0 ? stockCount : Infinity;

  const catIcon = product?.catIcon || "🍽️";

  /* =========================================================
     ADD TO CART
     ========================================================= */

  const addToCart = useCallback(() => {
    if (!p) return;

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
      catIcon,
    });

    toast.success(`${p.name} added to cart`);

    /*
     * Close rather than navigate back.
     *
     * The page version of this called `router.back()` so the customer would
     * land where they left off. There is nothing to navigate back to here -
     * they never left - and the caller still has its scroll position and its
     * category filter, which is the thing worth keeping.
     */
    onOpenChange?.(false);
  }, [
    addItem,
    p,
    qty,
    unitPrice,
    variantLabels,
    addonsPicked,
    cakeMsg,
    diet,
    catIcon,
    onOpenChange,
  ]);

  const currentImage = p?.images?.[imgIdx];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-t-3xl p-0 md:bottom-6 md:mx-auto md:h-[85vh] md:max-h-[85vh] md:max-w-4xl md:rounded-2xl md:border"
      >
        {/* =====================================================
            HEADER
        ===================================================== */}

        <div className="shrink-0 border-b bg-white px-4 pb-3 pt-3 md:sr-only">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-neutral-300" />

          {p ? (
            /*
             * The name and price live in the card under the image, so the
             * header carries no visible copy - only the dialog's accessible
             * name, kept sr-only so Radix still labels the sheet.
             */
            <>
              <SheetTitle className="sr-only">{p.name}</SheetTitle>

              <SheetDescription className="sr-only">
                {p.description || p.name}
              </SheetDescription>
            </>
          ) : (
            /* Radix still wants an accessible name on the dialog while the
               product is loading (or the fetch failed). The title and
               description move into the spacer that keeps the header height
               stable - and there is only ever one SheetTitle per state, since
               two titles in one dialog would split the screen reader's label
               between them. */
            <div className="h-6">
              <SheetTitle className="sr-only">Product details</SheetTitle>

              <SheetDescription className="sr-only">
                {error ? "Product not found" : "Loading product…"}
              </SheetDescription>
            </div>
          )}
        </div>

        {/* =====================================================
            BODY
        ===================================================== */}

        <div className="flex-1 overflow-y-auto overscroll-contain bg-neutral-50 px-4 py-4 md:grid md:grid-cols-2 md:gap-6 md:overflow-hidden md:px-6 md:py-6">
          {loading ? (
            <div className="grid min-h-[240px] place-items-center md:col-span-2">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-7 w-7 animate-spin text-neutral-400" />

                <p className="text-sm text-muted-foreground">
                  Loading product…
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="grid min-h-[240px] place-items-center text-center md:col-span-2">
              <div>
                <div className="text-5xl">🍽️</div>

                <h2 className="mt-3 text-lg font-bold">Product not found</h2>

                <p className="mt-1 text-sm text-muted-foreground">{error}</p>

                <Button
                  type="button"
                  variant="outline"
                  className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  onClick={() => onOpenChange?.(false)}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : p ? (
            <>
              {/* LEFT COLUMN on desktop: the gallery, on its own scroll. */}
              <div className="md:overflow-y-auto md:pr-1">
              {/* ===================================================
                  IMAGE
              =================================================== */}

              {/* Square frame with padding + object-contain: any uploaded aspect ratio stays whole. */}
              <div className="relative aspect-square overflow-hidden rounded-2xl bg-white p-2 shadow-sm">
                {currentImage && !imageErrors[imgIdx] ? (
                  <img
                    src={currentImage}
                    alt={p.name || "Product"}
                    className="h-full w-full object-contain"
                    onError={() =>
                      setImageErrors((previous) => ({
                        ...previous,
                        [imgIdx]: true,
                      }))
                    }
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-5xl">
                    {catIcon}
                  </div>
                )}

                {productLabel.enabled &&
                  productLabel.kind === "diet" &&
                  diet !== "all" && (
                  <div className="absolute left-2 top-2 inline-flex items-center gap-2 rounded-lg bg-white/90 px-1 py-1 text-xs font-semibold text-slate-900 shadow-sm backdrop-blur">
                    <DietSymbol
                      diet={diet}
                      title={productLabelValueText(t, diet)}
                    />
                  </div>
                )}

                {productLabel.enabled && productLabel.kind === "gender" && (
                  <div className="absolute left-2 top-2 inline-flex items-center gap-2 rounded-lg bg-white/90 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-700 shadow-sm backdrop-blur">
                    {genderLabel}
                  </div>
                )}
              </div>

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
                          onError={() =>
                            setImageErrors((previous) => ({
                              ...previous,
                              [index]: true,
                            }))
                          }
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-neutral-100 text-xl">
                          {catIcon}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
              </div>

              {/* RIGHT COLUMN on desktop: everything that is not the gallery. */}
              <div className="md:overflow-y-auto">
              {/* ===================================================
                  PRICE / DESCRIPTION / BADGES
              =================================================== */}

              <div className="mt-4 rounded-2xl bg-white p-4 md:mt-0">
                {badgeList(p.badges).length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {badgeList(p.badges).map((badge) => (
                      <Badge
                        key={badge}
                        style={{
                          background: t.primaryColor,
                          color: getReadableColor(t.primaryColor || "#111827"),
                        }}
                      >
                        {badge}
                      </Badge>
                    ))}
                  </div>
                )}

                <h2 className="text-xl font-black text-neutral-900">
                  {p.name}
                </h2>

                <div className="mt-1 text-2xl font-bold text-neutral-900">
                  {inr(base)}
                </div>

                {p.description && (
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {p.description}
                  </p>
                )}
              </div>

              {/* ===================================================
                  VARIANTS
              =================================================== */}

              {(p.variants || []).map((variant, variantIndex) => {
                const key = variant.id || `variant-${variantIndex}`;

                const options = variant.options || [];

                const selectedIndex = variantIdx[key] ?? 0;

                return (
                  <div key={key} className="mt-4 rounded-2xl bg-white p-4">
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
                          className="rounded-full border-2 px-4 py-2 text-sm transition"
                          style={
                            selectedIndex === optionIndex
                              ? {
                                  background: t.primaryColor || "#111827",
                                  borderColor: getReadableTextColor(
                                    t.primaryColor || "#111827",
                                    "#ffffff",
                                  ),
                                  color: getReadableColor(
                                    t.primaryColor || "#111827",
                                  ),
                                }
                              : { borderColor: "#D1D5DB" }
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

              {/* ===================================================
                  ADDONS
              =================================================== */}

              {p.addons?.length > 0 && (
                <div className="mt-4 rounded-2xl bg-white p-4">
                  <Label className="text-sm font-semibold">Add-ons</Label>

                  <div className="mt-2 space-y-2">
                    {p.addons.map((addon, addonIndex) => {
                      const key = addon.id || `addon-${addonIndex}`;

                      return (
                        <label
                          key={key}
                          className="flex cursor-pointer items-center justify-between rounded-lg border p-3 hover:border-neutral-400"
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

              {/* ===================================================
                  OPTIONAL PRODUCT NOTE
              =================================================== */}

              {p.allowCakeMessage && (
                <div className="mt-4 rounded-2xl bg-white p-4">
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
              </div>
            </>
          ) : null}
        </div>

        {/* =====================================================
            FOOTER - qty + add
        ===================================================== */}

        {p && (
          <div className="shrink-0 border-t bg-white px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 rounded-full border-2 px-2 py-1">
                <button
                  type="button"
                  aria-label="Decrease quantity"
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
                  aria-label="Increase quantity"
                  onClick={() =>
                    setQty((previous) => Math.min(maxQty, previous + 1))
                  }
                  className="h-8 w-8 rounded-full hover:bg-neutral-100"
                >
                  <Plus className="mx-auto h-4 w-4" />
                </button>
              </div>

              <Button
                type="button"
                disabled={soldOut}
                className="h-12 flex-1 text-base font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

                onClick={addToCart}
              >
                <ShoppingBag className="mr-2 h-5 w-5" />

                {outOfStock
                  ? "Out of stock"
                  : !p.available
                    ? "Unavailable"
                    : `Add to cart - ${inr(total)}`}
              </Button>
            </div>

            {trackStock && stockCount > 0 && stockCount <= 3 && (
              <p className="mt-2 text-center text-xs font-semibold text-amber-600">
                Hurry, only {stockCount} left
              </p>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
