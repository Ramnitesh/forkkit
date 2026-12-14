"use client";

/* ============================================================
   RETAIL & LIFESTYLE  (browse-first, Myntra-style)
   ============================================================

   The page body only: the shared chrome already renders the store
   identity, cart and profile button, and stays put across the whole
   store. What lives here, top to bottom:

     hero banner with SHOP NOW
     announcement strip
     sticky search bar + section nav (New arrivals / Categories / ...)
     shop by category
     new arrivals rail
     featured collection banner
     trending products
     offers
     wishlist (when saved)
     all products preview -> the full, paginated /shop route
     about + contact + Indocia footer

   The home is a landing page now. Searching, filtering and paging a
   catalogue of any size happen on `/t/<slug>/shop`; tapping a product
   opens its own page under `/t/<slug>/shop/<id>`, where related products
   are shown underneath. The Add button still uses the `quickAdd` handler
   owned by the page so the cart stays the single source of truth.
*/

import { useMemo, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  BadgePercent,
  Check,
  Heart,
  Search,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from "lucide-react";

import IndociaFooter from "@/components/slug/common/indocia-footer";
import { useWishlistStore } from "@/lib/storefront/wishlist-store";
import { getTenantUrl } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";
import { isCodEnabled } from "@/lib/payments/payment-settings";
import { resolveReturnSettings } from "@/lib/business/return-settings";
import { whatsappNumber as waNumber } from "@/lib/core/phone";
import { useCartQty } from "./shared/cart-qty";
import { WishlistRow } from "./shared/wishlist-row";
import { ContactCard, ProductCard, SectionHeading } from "./shared/ui";

/* =========================================================
   HELPERS
========================================================= */

/** The number of products the home previews before sending you to /shop. */
const PREVIEW_COUNT = 8;

function scrollToId(id) {
  if (typeof document === "undefined") return;

  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* =========================================================
   TEMPLATE
========================================================= */

export function RetailTemplate({ data, slug, quickAdd }) {
  const t = data?.tenant || {};
  const categories = data?.categories || [];
  const products = data?.products || [];

  /*
   * Storefront promises, derived from what the business actually configured.
   * Buying and refund claims used to be hardcoded, which meant the strip could
   * advertise COD or returns the store had switched off. Both now come from
   * the same resolvers the cart and order pages read.
   */
  const returnSettings = resolveReturnSettings(t);

  const announcements = [
    "New arrivals every week",
    ...(returnSettings.enabled
      ? [
          `${returnSettings.windowDays}-day easy returns`,
          ...(returnSettings.policy ? [returnSettings.policy] : []),
        ]
      : []),
    ...(isCodEnabled(t) ? ["Cash on delivery"] : []),
  ];

  const router = useRouter();

  /* Live cart counts drive the add → stepper swap on every card. */
  const { counts, decrement, increment } = useCartQty();

  const {
    ids: wishlistIds,
    toggle: toggleWish,
    remove: removeWish,
  } = useWishlistStore(slug);

  const [search, setSearch] = useState("");

  const catById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  );

  /* Everything that can currently be bought, with its category name. */
  const available = useMemo(
    () =>
      products
        .filter((p) => p.available !== false)
        .map((p) => ({
          ...p,
          cat: catById[p.categoryId]?.name || p.cat || "",
        })),
    [products, catById],
  );

  const newArrivals = useMemo(() => available.slice(0, 8), [available]);

  /* Saved products the shopper can still buy (quietly drops deleted ones). */
  const wishlistProducts = useMemo(
    () => available.filter((p) => wishlistIds.includes(p.id)),
    [available, wishlistIds],
  );

  const trending = useMemo(
    () =>
      [...available]
        .sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0))
        .slice(0, 4),
    [available],
  );

  const deals = useMemo(
    () => available.filter((p) => p.discountPrice).slice(0, 4),
    [available],
  );

  const preview = useMemo(() => available.slice(0, PREVIEW_COUNT), [available]);

  /* Product taps open the dedicated product page (with related items). */
  const open = (p) => router.push(getTenantUrl(slug, `/shop/${productRef(p)}`));

  /*
   * A product with variants, add-ons or a cake-message field cannot be added
   * correctly from the card: those choices are made on the product page. Send
   * the shopper there first; plain products keep the one-tap quick add.
   */
  const needsProductDetails = (p) =>
    Boolean(
      p?.variants?.length ||
        p?.addons?.length ||
        p?.allowCakeMessage,
    );

  const add = (p) => {
    if (needsProductDetails(p)) {
      open(p);
      return;
    }

    if (quickAdd) quickAdd(p, catById[p.categoryId]?.icon || "🛍️");
    else open(p);
  };

  /* Wishlist heart + quantity stepper wiring shared by every card. */
  const bump = (p) => {
    if (!increment(p)) add(p);
  };

  const cardExtras = (p) => ({
    qty: counts[p.id] || 0,
    onIncrement: bump,
    onDecrement: (product) => decrement(product.id),
    wishlisted: wishlistIds.includes(p.id),
    onToggleWish: (product) => toggleWish(product.id),
  });

  const jump = (id) => (event) => {
    event.preventDefault();
    scrollToId(id);
  };

  const submitSearch = (event) => {
    event.preventDefault();

    const term = search.trim();

    router.push(
      getTenantUrl(
        slug,
        term ? `/shop?q=${encodeURIComponent(term)}` : "/shop",
      ),
    );
  };

  const shopHref = getTenantUrl(slug, "/shop");

  const navTabs = [
    newArrivals.length && { id: "new-arrivals", label: "New Arrivals" },
    categories.length && { id: "shop-category", label: "Categories" },
    { id: "featured", label: "Collections" },
    trending.length && { id: "trending", label: "Bestsellers" },
    deals.length && { id: "offers", label: "Offers" },
    wishlistProducts.length && {
      id: "wishlist",
      label: `Wishlist (${wishlistProducts.length})`,
    },
  ].filter(Boolean);

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      {/* =====================================================
          HERO

          Full-bleed on purpose: the shared header overlays the
          storefront home, so the first thing it paints over has to be
          an image rather than a strip of flat colour.
      ===================================================== */}
      <section className="relative h-[380px] w-full md:h-[520px]">
        <div className="relative h-full w-full">
          {t.banner ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={t.banner}
              alt={t.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              className="h-full w-full"
              style={{
                background: `linear-gradient(135deg, #0f172a 0%, ${
                  t.primaryColor || "#4f46e5"
                } 100%)`,
              }}
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />

          <div className="absolute inset-0 flex flex-col justify-center gap-3 p-6 md:p-12">
            <span className="w-fit rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-white backdrop-blur">
              New season
            </span>

            <h1 className="max-w-lg text-3xl font-black leading-tight text-white md:text-5xl">
              Discover Our Collection
            </h1>

            {t.tagline && (
              <p className="max-w-md text-sm text-white/80 md:text-base">
                {t.tagline}
              </p>
            )}

            <div className="mt-2 flex flex-wrap gap-2">
              <Button asChild size="lg">
                <Link href={shopHref}>
                  <ShoppingBag className="h-5 w-5" />
                  Shop now
                </Link>
              </Button>

              {t.whatsappNumber && (
                <Button asChild size="lg" variant="secondary">
                  <a
                    href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Chat with us
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          ANNOUNCEMENT STRIP
      ===================================================== */}
      <div
        className="text-white"
        style={{ backgroundColor: t.primaryColor || "#4f46e5" }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-3 overflow-x-auto px-4 py-2 md:px-8">
          <span className="shrink-0 rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-black uppercase tracking-wide">
            Offers
          </span>

          {announcements.map((label) => (
            <span
              key={label}
              className="whitespace-nowrap text-[11px] font-semibold text-white/85"
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* =====================================================
          STICKY SEARCH + SECTION NAV
      ===================================================== */}
      <div className="sticky top-14 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <form
            onSubmit={submitSearch}
            className="flex items-center gap-2 py-2.5"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search all products..."
                className="h-10 rounded-full pl-9 pr-9 text-slate-900"
                aria-label="Search products"
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <Button
              type="submit"
              className="h-10 shrink-0 rounded-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

            >
              Search
            </Button>
          </form>

          <nav className="-mb-px flex gap-5 overflow-x-auto">
            {navTabs.map((tab) => (
              <a
                key={tab.id}
                href={`#${tab.id}`}
                onClick={jump(tab.id)}
                className="shrink-0 border-b-2 border-transparent py-2 text-sm font-semibold text-slate-500 transition hover:border-slate-900 hover:text-slate-900"
              >
                {tab.label}
              </a>
            ))}

            <Link
              href={shopHref}
              className="shrink-0 border-b-2 border-transparent py-2 text-sm font-semibold text-slate-500 transition hover:border-slate-900 hover:text-slate-900"
            >
              All products
            </Link>
          </nav>
        </div>
      </div>

      {/* =====================================================
          SHOP BY CATEGORY
      ===================================================== */}
      {categories.length > 0 && (
        <section
          id="shop-category"
          className="mx-auto max-w-6xl scroll-mt-40 px-4 pt-12 md:px-8"
        >
          <SectionHeading eyebrow="Browse" title="Shop by category" />

          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  router.push(
                    getTenantUrl(slug, `/shop?cat=${encodeURIComponent(c.id)}`),
                  )
                }
                className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
              >
                {c.icon ? `${c.icon} ` : ""}
                {c.name}
              </button>
            ))}

            <Link
              href={shopHref}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-md"
            >
              View all
            </Link>
          </div>
        </section>
      )}

      {/* =====================================================
          NEW ARRIVALS
      ===================================================== */}
      {newArrivals.length > 0 && (
        <section
          id="new-arrivals"
          className="mt-12 scroll-mt-40 border-y border-slate-200 bg-white py-12"
        >
          <div className="mx-auto max-w-6xl px-4 md:px-8">
            <SectionHeading
              eyebrow="Just in"
              title="New arrivals"
              action="View all"
              actionHref={shopHref}
            />

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
              {newArrivals.map((p, index) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.03, 0.2) }}
                >
                  <ProductCard
                    p={p}
                    t={t}
                    cta="View"
                    onOpen={open}
                    onAdd={add}
                    emoji="🛍️"
                    {...cardExtras(p)}
                  />
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================
          FEATURED COLLECTION BANNER
      ===================================================== */}
      <section id="featured" className="scroll-mt-40 py-12">
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <div
            className="relative overflow-hidden rounded-3xl px-6 py-12 text-center text-white md:py-16"
            style={{
              background: `linear-gradient(120deg, ${
                t.primaryColor || "#4f46e5"
              } 0%, #0f172a 100%)`,
            }}
          >
            <Sparkles className="mx-auto h-7 w-7 text-white/80" />

            <p className="mt-3 text-xs font-bold uppercase tracking-[0.25em] text-white/70">
              Featured collection
            </p>

            <h2 className="mx-auto mt-2 max-w-xl text-2xl font-black leading-tight md:text-4xl">
              {t.name} - handpicked for you
            </h2>

            <p className="mx-auto mt-3 max-w-lg text-sm text-white/75">
              A tight edit of our best-loved pieces, refreshed every season.
            </p>

            <Button asChild size="lg" variant="secondary" className="mt-6 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
              <Link href={shopHref}>Explore now</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* =====================================================
          TRENDING
      ===================================================== */}
      {trending.length > 0 && (
        <section
          id="trending"
          className="scroll-mt-40 border-y border-slate-200 bg-white py-12"
        >
          <div className="mx-auto max-w-6xl px-4 md:px-8">
            <SectionHeading
              eyebrow="Loved by customers"
              title="Trending products"
              action="View all"
              actionHref={shopHref}
            />

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
              {trending.map((p) => (
                <ProductCard
                  key={p.id}
                  p={p}
                  t={t}
                  cta="View"
                  onOpen={open}
                  onAdd={add}
                  emoji="🛍️"
                  {...cardExtras(p)}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================
          OFFERS
      ===================================================== */}
      {deals.length > 0 && (
        <section id="offers" className="scroll-mt-40 py-12">
          <div className="mx-auto max-w-6xl px-4 md:px-8">
            <SectionHeading
              eyebrow="Limited time"
              title="Offers of the day"
              action="View all"
              actionHref={shopHref}
            />

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
              {deals.map((p) => (
                <ProductCard
                  key={p.id}
                  p={p}
                  t={t}
                  cta="View"
                  onOpen={open}
                  onAdd={add}
                  emoji="🛍️"
                  {...cardExtras(p)}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================
          WISHLIST
      ===================================================== */}
      {wishlistProducts.length > 0 && (
        <section
          id="wishlist"
          className="scroll-mt-40 border-y border-rose-100 bg-rose-50/40 py-12"
        >
          <div className="mx-auto max-w-6xl px-4 md:px-8">
            <SectionHeading
              eyebrow={`${wishlistProducts.length} saved`}
              title="Your wishlist"
            />

            <div className="grid gap-3 md:grid-cols-2">
              {wishlistProducts.map((p) => (
                <WishlistRow
                  key={p.id}
                  product={p}
                  t={t}
                  qty={counts[p.id] || 0}
                  onOpen={open}
                  onAdd={add}
                  onIncrement={bump}
                  onDecrement={(product) => decrement(product.id)}
                  onRemove={removeWish}
                />
              ))}
            </div>

            <div className="mt-6 text-center">
              <Button asChild variant="outline">
                <Link href={getTenantUrl(slug, "/wishlist")}>
                  Open full wishlist
                  <Heart className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================
          ALL PRODUCTS (preview)
      ===================================================== */}
      <section
        id="catalogue"
        className="mx-auto max-w-6xl scroll-mt-40 px-4 pb-20 pt-12 md:px-8"
      >
        <SectionHeading eyebrow="Curated for you" title="All products" />

        {preview.length > 0 && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
            {preview.map((p) => (
              <ProductCard
                key={p.id}
                p={p}
                t={t}
                cta="View"
                onOpen={open}
                onAdd={add}
                emoji="🛍️"
                {...cardExtras(p)}
              />
            ))}
          </div>
        )}

        <div className="mt-8 text-center">
          <Button
            type="button"
            size="lg"
            style={{
              backgroundColor: t.primaryColor || "#0f172a",
              color: "#fff",
            }}
            onClick={() => router.push(shopHref)}
          >
            Browse all {available.length > 0 ? available.length : ""} products
          </Button>
        </div>
      </section>

      {/* =====================================================
          ABOUT / CONTACT
      ===================================================== */}
      <section
        id="contact"
        className="scroll-mt-40 border-t border-slate-200 bg-white py-14"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-2 md:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
              About
            </p>

            <h2 className="mt-2 text-2xl font-black text-slate-900">
              {t.name}
            </h2>

            {t.tagline && (
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-500">
                {t.tagline}
              </p>
            )}

            <ul className="mt-5 space-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-slate-400" />
                Local delivery & pickup
              </li>
              <li className="flex items-center gap-2">
                <BadgePercent className="h-4 w-4 text-slate-400" />
                Save on every offer
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-slate-400" />
                100% genuine products
              </li>
            </ul>
          </div>

          <ContactCard t={t} />
        </div>
      </section>

      <IndociaFooter primaryColor={t.primaryColor} />
    </main>
  );
}
