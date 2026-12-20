"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { ChevronLeft, ChevronRight, Filter, Search, X } from "lucide-react";

import IndociaFooter from "@/components/slug/common/indocia-footer";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { useWishlistStore } from "@/lib/storefront/wishlist-store";
import { getTenantUrl } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";
import { ProductCard } from "@/components/slug/templates/industry/shared/ui";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import {
  LabelChips,
  productLabelValueText,
} from "@/components/slug/common/product-label";
import { useCartQty } from "@/components/slug/templates/industry/shared/cart-qty";
import { useStorefrontCart } from "@/components/slug/templates/industry/shared/cart-add";
import {
  getFirstTouchAttribution,
  getVisitorId,
  sendVisitorEvent,
} from "@/lib/core/visitor-tracking";

const PAGE_SIZE = 24;

const PRICE_BANDS = [
  { key: "all", label: "All prices" },
  { key: "lt500", label: "Under ₹500", min: null, max: 499 },
  { key: "500-1000", label: "₹500 – ₹999", min: 500, max: 999 },
  { key: "1000-2500", label: "₹1,000 – ₹2,499", min: 1000, max: 2499 },
  { key: "gte2500", label: "₹2,500 & above", min: 2500, max: null },
];

const SORTERS = [
  { key: "featured", label: "Featured" },
  { key: "price-asc", label: "Price: Low to High" },
  { key: "price-desc", label: "Price: High to Low" },
  { key: "rating", label: "Top rated" },
];

/**
 * The full catalogue, on its own route.
 *
 * The home page shows a taste of each collection; this is where a store with
 * thousands of products is actually browsed. Filtering, sorting and paging all
 * happen in the database (see /api/tenant/[slug]/products), so the payload is
 * one screenful no matter how big the catalogue gets.
 */
export default function ShopPage() {
  const params = useParams();
  const router = useRouter();

  const slug = params?.slug;

  const { primary } = useTenantTheme();

  const { counts, decrement, increment } = useCartQty();
  const { add } = useStorefrontCart(slug);

  const { ids: wishlistIds, toggle: toggleWish } = useWishlistStore(slug);

  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [priceBand, setPriceBand] = useState("all");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState("featured");
  const [label, setLabel] = useState("all");
  const [page, setPage] = useState(1);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2 || !slug) return undefined;

    const timer = setTimeout(() => {
      sendVisitorEvent("search_query", {
        visitorId: getVisitorId(),
        tenantSlug: slug,
        pagePath: window.location.pathname,
        searchQuery: query,
        ...getFirstTouchAttribution(),
      });
    }, 900);

    return () => clearTimeout(timer);
  }, [q, slug]);

  /*
   * Theme colour plus the label-relevant tenant fields the products API
   * returns, so the chips and card markers resolve the product label
   * without a second catalogue fetch.
   */
  const t = useMemo(
    () => ({ primaryColor: primary, ...(result?.tenant || {}) }),
    [primary, result],
  );

  /* Seed the filters from the URL once, so a shared link or a "browse all"
     button can land on a pre-filtered view. Read from window rather than
     useSearchParams to avoid needing a Suspense boundary. */
  useEffect(() => {
    if (typeof window === "undefined") return;

    const sp = new URLSearchParams(window.location.search);

    if (sp.get("q")) setQ(sp.get("q"));
    if (sp.get("cat")) setCategoryId(sp.get("cat"));
    if (sp.get("price")) setPriceBand(sp.get("price"));
    if (sp.get("stock") === "1") setInStockOnly(true);
    if (sp.get("sort")) setSort(sp.get("sort"));
    if (sp.get("label")) setLabel(sp.get("label"));
  }, []);

  /* A new filter set always restarts at page one. */
  useEffect(() => {
    setPage(1);
  }, [q, categoryId, priceBand, inStockOnly, sort, label]);

  useEffect(() => {
    if (!slug) return undefined;

    const controller = new AbortController();

    const band = PRICE_BANDS.find((b) => b.key === priceBand);

    const search = new URLSearchParams();
    search.set("page", String(page));
    search.set("limit", String(PAGE_SIZE));
    if (q.trim()) search.set("q", q.trim());
    if (categoryId !== "all") search.set("categoryId", categoryId);
    if (band?.min !== null && band?.min !== undefined)
      search.set("minPrice", String(band.min));
    if (band?.max !== null && band?.max !== undefined)
      search.set("maxPrice", String(band.max));
    if (inStockOnly) search.set("inStock", "true");
    if (sort !== "featured") search.set("sort", sort);
    if (label !== "all") search.set("label", label);

    setLoading(true);

    fetch(`/api/tenant/${encodeURIComponent(slug)}/products?${search}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.status === 403) {
          throw new Error(
            "This store is currently unavailable. Please check back soon.",
          );
        }
        if (!response.ok) throw new Error("Failed to load products");
        return response.json();
      })
      .then((data) => {
        setResult(data);
        setError("");
      })
      .catch((fetchError) => {
        if (fetchError.name === "AbortError") return;
        setError(fetchError.message || "Something went wrong");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [slug, q, categoryId, priceBand, inStockOnly, sort, label, page]);

  const products = result?.products || [];
  const categories = result?.categories || [];
  const total = result?.total || 0;
  const pages = result?.pages || 1;

  const openProduct = useCallback(
    (product) => {
      router.push(getTenantUrl(slug, `/shop/${productRef(product)}`));
    },
    [router, slug],
  );

  const bump = useCallback(
    (product) => {
      if (!increment(product)) add(product, { catIcon: "🛍️" });
    },
    [add, increment],
  );

  const cardExtras = useCallback(
    (product) => ({
      qty: counts[product.id] || 0,
      onIncrement: bump,
      onDecrement: (item) => decrement(item.id),
      wishlisted: wishlistIds.includes(product.id),
      onToggleWish: (item) => toggleWish(item.id),
    }),
    [bump, counts, decrement, toggleWish, wishlistIds],
  );

  const resetFilters = () => {
    setQ("");
    setCategoryId("all");
    setPriceBand("all");
    setInStockOnly(false);
    setSort("featured");
    setLabel("all");
  };

  const hasFilters =
    Boolean(q) ||
    categoryId !== "all" ||
    priceBand !== "all" ||
    inStockOnly ||
    label !== "all";

  const productLabel = resolveProductLabel(t);

  const filters = (
    <ShopFilters
      categories={categories}
      categoryId={categoryId}
      onCategory={setCategoryId}
      priceBand={priceBand}
      onPriceBand={setPriceBand}
      inStockOnly={inStockOnly}
      onInStockOnly={setInStockOnly}
      sort={sort}
      onSort={setSort}
    />
  );

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-3 py-6 md:px-4">
        <nav className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Link
            href={getTenantUrl(slug, "")}
            className="transition hover:text-slate-900"
          >
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-slate-900">All products</span>
        </nav>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-slate-900 md:text-3xl">
              All products
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {loading && !result
                ? "Loading…"
                : `${total} product${total === 1 ? "" : "s"}`}
            </p>
          </div>
        </div>

        <div className="mt-5 flex gap-8">
          {/* Desktop filter rail */}
          <aside className="hidden w-56 shrink-0 lg:block">
            <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-4">
              {filters}
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            {/* Toolbar */}
            <div className="sticky top-14 z-30 -mx-4 mb-4 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur md:mx-0 md:rounded-2xl md:border">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={q}
                    onChange={(event) => setQ(event.target.value)}
                    placeholder="Search products..."
                    className="h-10 rounded-full pl-9 pr-9"
                    aria-label="Search products"
                  />
                  {q && (
                    <button
                      type="button"
                      onClick={() => setQ("")}
                      aria-label="Clear search"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="h-10 shrink-0 rounded-full lg:hidden border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  onClick={() => setFiltersOpen(true)}
                >
                  <Filter className="h-4 w-4" />
                  <span>Filter</span>
                </Button>
              </div>
            </div>

            {productLabel.enabled && (
              <LabelChips
                t={t}
                value={label}
                onChange={setLabel}
                className="mb-4"
              />
            )}

            {hasFilters && (
              <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">Active filters:</span>

                {q && <FilterPill onClear={() => setQ("")}>{q}</FilterPill>}

                {label !== "all" && (
                  <FilterPill onClear={() => setLabel("all")}>
                    {productLabelValueText(t, label)}
                  </FilterPill>
                )}

                {categoryId !== "all" && (
                  <FilterPill onClear={() => setCategoryId("all")}>
                    {categories.find((c) => c.id === categoryId)?.name}
                  </FilterPill>
                )}

                {priceBand !== "all" && (
                  <FilterPill onClear={() => setPriceBand("all")}>
                    {PRICE_BANDS.find((b) => b.key === priceBand)?.label}
                  </FilterPill>
                )}

                {inStockOnly && (
                  <FilterPill onClear={() => setInStockOnly(false)}>
                    In stock
                  </FilterPill>
                )}
              </div>
            )}

            {error ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white py-16 text-center">
                <p className="text-sm font-semibold text-slate-700">{error}</p>
              </div>
            ) : loading && !result ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4">
                {Array.from({ length: 9 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white py-16 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  No products match your filters.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  onClick={resetFilters}
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4">
                  {products.map((product) => (
                    <ProductCard
                      key={product.id}
                      p={product}
                      t={t}
                      cta="View"
                      emoji="🛍️"
                      onOpen={openProduct}
                      onAdd={(item) => add(item, { catIcon: "🛍️" })}
                      {...cardExtras(product)}
                    />
                  ))}
                </div>

                <Pagination
                  page={page}
                  pages={pages}
                  onChange={(next) => {
                    setPage(next);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[88vh] overflow-y-auto rounded-t-3xl"
        >
          <SheetTitle className="text-base font-bold">
            Filters &amp; sort
          </SheetTitle>
          <SheetDescription className="sr-only">
            Refine the product catalogue
          </SheetDescription>

          <div className="mt-4">{filters}</div>

          <Button
            type="button"
            className="mt-6 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={() => setFiltersOpen(false)}
          >
            Show results
          </Button>
        </SheetContent>
      </Sheet>

      <IndociaFooter primaryColor={primary} />
    </main>
  );
}

function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;

  const numbers = [];

  for (let i = 1; i <= pages; i += 1) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) {
      numbers.push(i);
    } else if (numbers[numbers.length - 1] !== "…") {
      numbers.push("…");
    }
  }

  return (
    <nav
      className="mt-8 flex flex-wrap items-center justify-center gap-2"
      aria-label="Pagination"
    >
      <Button
        type="button"
        variant="outline"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft className="h-4 w-4" />
        Prev
      </Button>

      {numbers.map((number, index) =>
        number === "…" ? (
          <span
            key={`gap-${index}`}
            className="px-1 text-sm text-slate-400"
            aria-hidden="true"
          >
            …
          </span>
        ) : (
          <Button
            key={number}
            type="button"
            variant={number === page ? "default" : "outline"}
            className="h-9 w-9 px-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            aria-current={number === page ? "page" : undefined}
            onClick={() => onChange(number)}
          >
            {number}
          </Button>
        ),
      )}

      <Button
        type="button"
        variant="outline"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        Next
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  );
}

function FilterPill({ children, onClear }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 font-semibold text-white">
      {children}
      <button
        type="button"
        onClick={onClear}
        aria-label={`Remove ${children} filter`}
        className="/70 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }`}
    >
      {children}
    </button>
  );
}

function ShopFilters({
  categories,
  categoryId,
  onCategory,
  priceBand,
  onPriceBand,
  inStockOnly,
  onInStockOnly,
  sort,
  onSort,
}) {
  return (
    <div className="space-y-6">
      {categories.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
            Category
          </p>
          <div className="flex flex-wrap gap-2">
            <FilterChip
              active={categoryId === "all"}
              onClick={() => onCategory("all")}
            >
              All
            </FilterChip>
            {categories.map((category) => (
              <FilterChip
                key={category.id}
                active={categoryId === category.id}
                onClick={() => onCategory(category.id)}
              >
                {category.icon ? `${category.icon} ` : ""}
                {category.name}
              </FilterChip>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
          Price
        </p>
        <div className="space-y-1.5">
          {PRICE_BANDS.map((band) => (
            <label
              key={band.key}
              className="flex cursor-pointer items-center gap-2 text-sm text-slate-700"
            >
              <input
                type="radio"
                name="shop-price-band"
                checked={priceBand === band.key}
                onChange={() => onPriceBand(band.key)}
              />
              {band.label}
            </label>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
          Availability
        </p>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(event) => onInStockOnly(event.target.checked)}
          />
          In stock only
        </label>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
          Sort by
        </p>
        <div className="space-y-1.5">
          {SORTERS.map((option) => (
            <label
              key={option.key}
              className="flex cursor-pointer items-center gap-2 text-sm text-slate-700"
            >
              <input
                type="radio"
                name="shop-sort"
                checked={sort === option.key}
                onChange={() => onSort(option.key)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
