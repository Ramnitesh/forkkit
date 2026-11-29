"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ChevronRight, Heart, Minus, Plus, ShoppingBag, Star } from "lucide-react";

import { toast } from "sonner";

import IndociaFooter from "@/components/slug/indocia-footer";
import { useTenantTheme } from "@/components/slug/tenant-theme-provider";
import { useWishlistStore } from "@/lib/wishlist-store";
import { getTenantUrl } from "@/lib/navigation";
import { productRef } from "@/lib/product-slug";
import {
  selectionFromVariantQuery,
  variantQueryFromSelection,
} from "@/lib/variant-query";
import {
  ProductCard,
  formatInr,
} from "@/components/slug/templates/industry/shared/ui";
import { useCartQty } from "@/components/slug/templates/industry/shared/cart-qty";
import { useStorefrontCart } from "@/components/slug/templates/industry/shared/cart-add";
import { ProductLabelMarker } from "@/components/slug/common/product-label";
import { resolveProductMessage } from "@/lib/product-message";
import { storefrontShowsVariantPriceDelta } from "@/lib/storefront-settings";

/**
 * One product, on its own page, with related products underneath.
 *
 * The storefront home opens a bottom sheet for a quick look, but a shared
 * product link - the kind a shopper copies out of the address bar - deserves
 * a real page. It reads the same public product endpoint the sheet uses and
 * pulls a handful of siblings from the paginated catalogue for "You may also
 * like".
 */
export default function RetailProductPage() {
  const params = useParams();
  const router = useRouter();

  const slug = params?.slug;
  const id = params?.id;

  const { primary } = useTenantTheme();

  const { add } = useStorefrontCart(slug);

  const { counts, decrement, increment } = useCartQty();

  const { ids: wishlistIds, toggle: toggleWish } = useWishlistStore(slug);

  const [product, setProduct] = useState(null);
  const [tenantInfo, setTenantInfo] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [imgIdx, setImgIdx] = useState(0);
  const [variantIdx, setVariantIdx] = useState({});
  const [selectedAddons, setSelectedAddons] = useState({});
  const [cakeMsg, setCakeMsg] = useState("");
  const [qty, setQty] = useState(1);

  /* Theme colour + the label-relevant tenant fields the product API
     returns, so the product marker resolves the label config. */
  const t = useMemo(
    () => ({ primaryColor: primary, ...(tenantInfo || {}) }),
    [primary, tenantInfo],
  );

  const productMessage = resolveProductMessage(t);

  const showVariantPriceDelta = storefrontShowsVariantPriceDelta(t);

  /* Load the product, then its category siblings. */
  useEffect(() => {
    if (!slug || !id) return undefined;

    let cancelled = false;

    setLoading(true);
    setError("");
    setProduct(null);
    setRelated([]);
    setImgIdx(0);
    setVariantIdx({});
    setSelectedAddons({});
    setCakeMsg("");
    setQty(1);

    async function load() {
      try {
        const response = await fetch(
          `/api/tenant/${encodeURIComponent(slug)}/product/${encodeURIComponent(
            id,
          )}`,
          { cache: "no-store" },
        );

        if (response.status === 403) {
          throw new Error(
            "This store is currently unavailable. Please check back soon.",
          );
        }

        if (!response.ok) throw new Error("Product not found");

        const data = await response.json();

        if (cancelled) return;

        if (!data?.product) throw new Error("Product not found");

        setProduct(data.product);

        if (data.tenant) setTenantInfo(data.tenant);

        const initialVariants = {};

        (data.product.variants || []).forEach((variant, index) => {
          initialVariants[variant.id || `variant-${index}`] = 0;
        });

        const selectedFromUrl = selectionFromVariantQuery(
          window.location.search,
          data.product.variants || [],
        );

        setVariantIdx({
          ...initialVariants,
          ...(selectedFromUrl || {}),
        });
        setLoading(false);

        if (data.product.categoryId) {
          const search = new URLSearchParams({
            categoryId: data.product.categoryId,
            exclude: data.product.id,
            limit: "8",
          });

          fetch(
            `/api/tenant/${encodeURIComponent(slug)}/products?${search}`,
            { cache: "no-store" },
          )
            .then((r) => (r.ok ? r.json() : null))
            .then((result) => {
              if (!cancelled && result) setRelated(result.products || []);
            })
            .catch(() => {});
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Unable to load product");
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [slug, id]);

  useEffect(() => {
    if (!product || typeof window === "undefined") return;

    const value = variantQueryFromSelection(product.variants || [], variantIdx);
    const url = new URL(window.location.href);
    const canonicalRef = product.slug || product.id;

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
  }, [product, variantIdx, id]);

  const p = product;

  const base = Number(p?.discountPrice ?? p?.price ?? 0);

  const { variantLabels, variantDelta } = useMemo(() => {
    const labels = [];
    let delta = 0;

    (p?.variants || []).forEach((variant, variantIndex) => {
      const key = variant.id || `variant-${variantIndex}`;
      const selectedOption = (variant.options || [])[variantIdx[key] ?? 0];

      if (!selectedOption) return;

      delta += Number(selectedOption.priceDelta || 0);
      labels.push(`${variant.name}: ${selectedOption.label}`);
    });

    return { variantLabels: labels, variantDelta: delta };
  }, [p, variantIdx]);

  const addonsPicked = (p?.addons || []).filter(
    (addon, index) => !!selectedAddons[addon.id || `addon-${index}`],
  );

  const addonSum = addonsPicked.reduce(
    (sum, addon) => sum + Number(addon.price || 0),
    0,
  );

  const unitPrice = base + variantDelta + addonSum;
  const total = unitPrice * qty;

  const tracked = p?.stockQty !== null && p?.stockQty !== undefined;
  const stockCount = tracked ? Number(p.stockQty) : null;
  const outOfStock = tracked && stockCount <= 0;
  const maxQty = tracked && stockCount > 0 ? stockCount : Infinity;

  const wishlisted = p ? wishlistIds.includes(p.id) : false;

  const addToCart = useCallback(() => {
    if (!p || outOfStock) return;

    add(p, {
      catIcon: "🛍️",
      qty,
      variantLabel: variantLabels.join(" | ") || null,
      addons: addonsPicked.map((addon) => ({
        name: addon.name,
        price: Number(addon.price || 0),
      })),
      cakeMessage: cakeMsg.trim() || null,
      unitPrice,
    });

    toast.success(`${p.name} added to cart`);
  }, [add, addonsPicked, cakeMsg, outOfStock, p, qty, unitPrice, variantLabels]);

  const bump = useCallback(
    (item) => {
      if (!increment(item)) add(item, { catIcon: "🛍️" });
    },
    [add, increment],
  );

  const openRelated = useCallback(
    (item) => {
      router.push(getTenantUrl(slug, `/shop/${productRef(item)}`));
    },
    [router, slug],
  );

  if (loading) {
    return (
      <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-2 md:px-8">
          <div className="aspect-square animate-pulse rounded-3xl bg-white" />
          <div className="space-y-4">
            <div className="h-8 w-2/3 animate-pulse rounded-full bg-white" />
            <div className="h-6 w-1/3 animate-pulse rounded-full bg-white" />
            <div className="h-24 w-full animate-pulse rounded-2xl bg-white" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !p) {
    return (
      <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
        <div className="mx-auto max-w-md px-4 py-24 text-center">
          <div className="text-5xl">🛍️</div>
          <h1 className="mt-4 text-xl font-black text-slate-900">
            Product not found
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {error || "We could not find this product."}
          </p>
          <Button asChild className="mt-6 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
            <Link href={getTenantUrl(slug, "/shop")}>Back to all products</Link>
          </Button>
        </div>
      </main>
    );
  }

  const hasDiscount = p.discountPrice && p.price && p.discountPrice < p.price;
  const images = p.images || [];
  const currentImage = images[imgIdx];

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
        <nav className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Link
            href={getTenantUrl(slug, "")}
            className="transition hover:text-slate-900"
          >
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link
            href={getTenantUrl(slug, "/shop")}
            className="transition hover:text-slate-900"
          >
            All products
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="line-clamp-1 text-slate-900">{p.name}</span>
        </nav>

        <div className="mt-5 grid gap-8 md:grid-cols-2">
          {/* Gallery */}
          <div>
            {/* Square frame with padding + object-contain keeps every aspect ratio fully visible. */}
            <div className="relative aspect-square overflow-hidden rounded-3xl border border-slate-200 bg-white p-2">
              {currentImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentImage}
                  alt={p.name || "Product"}
                  className={`h-full w-full object-contain ${outOfStock ? "grayscale" : ""}`}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-6xl">
                  🛍️
                </div>
              )}

              {hasDiscount && (
                <span className="absolute left-4 top-4 rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-white">
                  {Math.round(100 - (p.discountPrice / p.price) * 100)}% OFF
                </span>
              )}

              <button
                type="button"
                onClick={() => toggleWish(p.id)}
                aria-label={
                  wishlisted
                    ? `Remove ${p.name} from wishlist`
                    : `Save ${p.name} to wishlist`
                }
                aria-pressed={wishlisted}
                className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:bg-white"
              >
                <Heart
                  className={`h-5 w-5 ${ wishlisted ? "fill-rose-500 text-rose-500" : "text-slate-500" }`}
                />
              </button>
            </div>

            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => setImgIdx(index)}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white ${ index === imgIdx ? "border-slate-900" : "border-transparent" }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details */}
          <div>
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-2xl font-black leading-tight text-slate-900 md:text-3xl">
                {p.name}
              </h1>

              {p.rating ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-bold text-white">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {Number(p.rating).toFixed(1)}
                </span>
              ) : null}
            </div>

            <ProductLabelMarker t={t} value={p.diet} className="mt-2 w-fit" />

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-black text-slate-900">
                {formatInr(unitPrice)}
              </span>
              {hasDiscount && (
                <span className="text-sm text-slate-400 line-through">
                  {formatInr(p.price)}
                </span>
              )}
            </div>

            {outOfStock ? (
              <p className="mt-2 inline-flex rounded-full bg-slate-900 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                Out of stock
              </p>
            ) : tracked && stockCount <= 3 ? (
              <p className="mt-2 text-xs font-bold text-amber-600">
                Only {stockCount} left
              </p>
            ) : tracked ? (
              <p className="mt-2 text-xs font-semibold text-emerald-600">
                In stock
              </p>
            ) : null}

            {p.description && (
              <p className="mt-4 text-sm leading-7 text-slate-600">
                {p.description}
              </p>
            )}

            {(p.variants || []).map((variant, variantIndex) => {
              const key = variant.id || `variant-${variantIndex}`;

              return (
                <div key={key} className="mt-5">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                    {variant.name}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(variant.options || []).map((option, optionIndex) => (
                      <button
                        key={`${key}-${optionIndex}`}
                        type="button"
                        onClick={() =>
                          setVariantIdx((previous) => ({
                            ...previous,
                            [key]: optionIndex,
                          }))
                        }
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${ (variantIdx[key] ?? 0) === optionIndex ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300" }`}
                      >
                        {option.label}
                        {showVariantPriceDelta &&
                        Number(option.priceDelta || 0) > 0
                          ? ` (+${formatInr(option.priceDelta)})`
                          : ""}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {(p.addons || []).length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Add-ons
                </p>
                <div className="space-y-1.5">
                  {p.addons.map((addon, index) => {
                    const key = addon.id || `addon-${index}`;

                    return (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                      >
                        <span className="flex items-center gap-2">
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
                          {addon.name}
                        </span>
                        <span className="font-semibold">
                          {formatInr(addon.price)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {p.allowCakeMessage && (
              <div className="mt-5 rounded-2xl bg-white p-4">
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

            {/* Quantity + add */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-full border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => setQty((value) => Math.max(1, value - 1))}
                  aria-label="Decrease quantity"
                  className="grid h-10 w-10 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-[2rem] text-center text-sm font-bold text-slate-900">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQty((value) =>
                      Number.isFinite(maxQty)
                        ? Math.min(maxQty, value + 1)
                        : value + 1,
                    )
                  }
                  aria-label="Increase quantity"
                  className="grid h-10 w-10 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <Button
                type="button"
                size="lg"
                disabled={outOfStock}
                className="flex-1 whitespace-nowrap border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                style={
                  outOfStock
                    ? undefined
                    : { backgroundColor: primary, color: "#fff" }
                }
                onClick={addToCart}
              >
                <ShoppingBag className="h-5 w-5" />
                {outOfStock ? "Out of stock" : `Add to cart · ${formatInr(total)}`}
              </Button>
            </div>

            <p className="mt-3 text-xs font-semibold text-slate-500">
              {counts[p.id] || 0} in your cart
            </p>
          </div>
        </div>

        {/* Related */}
        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="text-xl font-black text-slate-900 md:text-2xl">
              You may also like
            </h2>

            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
              {related.map((item) => (
                <ProductCard
                  key={item.id}
                  p={item}
                  t={t}
                  cta="View"
                  emoji="🛍️"
                  onOpen={openRelated}
                  onAdd={(value) => add(value, { catIcon: "🛍️" })}
                  qty={counts[item.id] || 0}
                  onIncrement={bump}
                  onDecrement={(value) => decrement(value.id)}
                  wishlisted={wishlistIds.includes(item.id)}
                  onToggleWish={(value) => toggleWish(value.id)}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <IndociaFooter primaryColor={primary} />
    </main>
  );
}
