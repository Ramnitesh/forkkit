"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  BedDouble,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  ListFilter,
  Minus,
  Monitor,
  PackageOpen,
  Plus,
  ScanLine,
  Search,
  Store,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import { normalizeCode, skuFor } from "@/components/business/products/product-codes";
import {
  inr,
  parseArray,
  findProductByCode,
  productPrice,
  resourceAvailableLimit,
} from "@/components/pos/shared/pos-utils";

const RESOURCE_ICONS = {
  table: UtensilsCrossed,
  room: BedDouble,
  bed: BedDouble,
  seat: Armchair,
  chair: Armchair,
  parking: Car,
  workstation: Monitor,
  other: Armchair,
};

function usePosCatalogPageSize() {
  const getSize = () => {
    if (typeof window === "undefined") return 10;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // rough grid: cols by breakpoint, rows by available height
    const cols = w >= 1536 ? 5 : w >= 1024 ? 4 : w >= 640 ? 3 : 2;
    const rows = h >= 1100 ? 5 : h >= 900 ? 4 : h >= 700 ? 3 : 2;
    return Math.max(cols * rows, 8);
  };
  const [size, setSize] = useState(getSize);

  useEffect(() => {
    const onResize = () => setSize(getSize());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return size;
}

export default function PosCatalog({
  products,
  categories,
  resources = [],
  resourceAvailability = {},
  search,
  onSearchChange,
  bookingRecord = false,
  cartQuantities = {},
  onProductQtyChange,
  onAddProduct,
  onAddResource,
  onResourceQtyChange,
  onOpenBarcode,
  onOpenScanner,
  posConfig,
  blinkAdd = false,
}) {
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState("");
  const categoryMenuRef = useRef(null);
  const catalogPageSize = usePosCatalogPageSize();
  const [catalogPage, setCatalogPage] = useState(1);

  useEffect(() => {
    if (!categoryOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!categoryMenuRef.current?.contains(event.target)) {
        setCategoryOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [categoryOpen]);

  const toggleCategory = (id) => {
    setSelectedCategories((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const selected = new Set(selectedCategories);

    return products.filter((product) => {
      if (product.available === false) return false;
      if (
        selected.size > 0 &&
        !selected.has(product.categoryId || "uncategorised")
      ) {
        return false;
      }
      if (!query) return true;

      /* The SKU on labels and the products list is derived, so match it here too. */
      const code = normalizeCode(query);
      const skuMatches = code.length >= 3 && normalizeCode(skuFor(product, categories)).includes(code);

      return (
        skuMatches ||
        String(product.name || "")
          .toLowerCase()
          .includes(query) ||
        String(product.description || "")
          .toLowerCase()
          .includes(query) ||
        String(product.barcode || "").includes(query)
      );
    });
  }, [products, categories, selectedCategories, search]);

  /*
   * Resources are a separate catalog: product categories do not apply to
   * them, and they only appear while the register is working on a booking
   * or appointment. Every active resource is listed - a zero price still
   * needs to be attachable to the record.
   */
  const filteredResources = useMemo(() => {
    const query = search.trim().toLowerCase();

    return (Array.isArray(resources) ? resources : []).filter((resource) => {
      if (resource.isActive === false) return false;
      if (!query) return true;

      return [
        resource.name,
        resource.type,
        resource.zone,
        resource.description,
      ].some((field) =>
        String(field || "")
          .toLowerCase()
          .includes(query),
      );
    });
  }, [resources, search]);

  /*
   * Booking registers attach resources before selling anything, so resources
   * are the default tab whenever a booking has both assets and sellable items.
   * Tabs only appear when both catalogs are actually available.
   */
  const hasResources = useMemo(
    () =>
      bookingRecord &&
      (Array.isArray(resources) ? resources : []).some(
        (resource) => resource.isActive !== false,
      ),
    [bookingRecord, resources],
  );
  const hasProducts = useMemo(
    () => products.some((product) => product.available !== false),
    [products],
  );
  const [catalogTab, setCatalogTab] = useState(
    hasResources ? "resources" : "products",
  );

  useEffect(() => {
    setCatalogTab(hasResources ? "resources" : "products");
  }, [hasResources]);

  useEffect(() => {
    if (catalogTab === "resources") setCategoryOpen(false);
  }, [catalogTab]);

  const showTabs = hasResources && hasProducts;
  const showResources = hasResources && filteredResources.length > 0;
  const showProducts = !showTabs || catalogTab === "products";
  const showResourceGrid =
    showResources && (!showTabs || catalogTab === "resources");

  useEffect(() => {
    setCatalogPage(1);
  }, [search, selectedCategories, catalogTab, catalogPageSize]);

  const productTotalPages = Math.max(
    1,
    Math.ceil(filtered.length / catalogPageSize),
  );
  const resourceTotalPages = Math.max(
    1,
    Math.ceil(filteredResources.length / catalogPageSize),
  );
  const safeCatalogPage =
    showResourceGrid && !showProducts
      ? Math.min(catalogPage, resourceTotalPages)
      : Math.min(catalogPage, productTotalPages);
  const pagedProducts = filtered.slice(
    (safeCatalogPage - 1) * catalogPageSize,
    safeCatalogPage * catalogPageSize,
  );
  const pagedResources = filteredResources.slice(
    (safeCatalogPage - 1) * catalogPageSize,
    safeCatalogPage * catalogPageSize,
  );

  /*
   * The workspace owns the options sheet so every entry point - this card,
   * barcode entry and scanner - asks for variants/add-ons/messages the same
   * way. The catalog only forwards the product here.
   */
  const handleAddProduct = (product) => onAddProduct(product);

  const counts = useMemo(() => {
    const available = products.filter((product) => product.available !== false);
    const result = { all: available.length };

    for (const product of available) {
      const key = product.categoryId || "uncategorised";
      result[key] = (result[key] || 0) + 1;
    }

    return result;
  }, [products]);

  const itemLabel = bookingRecord ? "service" : "product";
  const itemPluralLabel = bookingRecord ? "services" : "products";
  const categoryName = (id) =>
    categories.find((category) => category.id === id)?.name || "Uncategorised";
  const visibleCategories = categories.filter((category) =>
    String(category.name || "")
      .toLowerCase()
      .includes(categoryQuery.trim().toLowerCase()),
  );

  return (
    <section className="flex h-full min-h-0 flex-col bg-muted lg:h-auto lg:flex-1">
      <div className="space-y-2 border-border bg-muted px-3 pb-2 pt-2 sm:px-4">
        <div className="flex items-start justify-between gap-2">
          {showTabs ? (
            <div className="flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setCatalogTab("resources")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                  catalogTab === "resources"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                Resources
                <span className="ml-1 text-[9px] opacity-70">
                  {filteredResources.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogTab("products")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                  catalogTab === "products"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {bookingRecord ? "Services" : "Products"}
                <span className="ml-1 text-[9px] opacity-70">
                  {filtered.length}
                </span>
              </button>
            </div>
          ) : (
            <span className="rounded-lg border border-border bg-card px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
              {bookingRecord ? "Services" : "Products"}
              <span className="ml-1 text-[9px] opacity-70">
                {filtered.length}
              </span>
            </span>
          )}

          {showProducts && (
            <div ref={categoryMenuRef} className="relative ml-auto">
              <button
                type="button"
                onClick={() => setCategoryOpen((open) => !open)}
                className="flex h-7 items-center gap-1 rounded-lg border border-input bg-secondary px-2 text-[10px] font-bold text-secondary-foreground transition hover:bg-secondary/80"
                aria-expanded={categoryOpen}
              >
                <ListFilter className="h-3.5 w-3.5" />
                Categories
                {selectedCategories.length > 0 ? (
                  <span className="rounded bg-primary/10 px-1 text-[9px] text-primary">
                    {selectedCategories.length}
                  </span>
                ) : null}
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>

              {categoryOpen && (
                <div className="absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-border bg-card p-1 shadow-lg">
                  <div className="relative p-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      autoFocus
                      value={categoryQuery}
                      onChange={(event) => setCategoryQuery(event.target.value)}
                      placeholder="Search categories"
                      className="h-8 pl-7 text-[11px]"
                    />
                  </div>

                  <div className="max-h-44 overflow-y-auto px-0.5 pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCategories([])}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-foreground hover:bg-muted"
                    >
                      <span>All categories</span>
                      {selectedCategories.length === 0 ? (
                        <Check className="h-3 w-3 text-primary" />
                      ) : null}
                    </button>

                    {visibleCategories.length ? (
                      visibleCategories.map((category) => {
                        const checked = selectedCategories.includes(
                          category.id,
                        );

                        return (
                          <button
                            key={category.id}
                            type="button"
                            onClick={() => toggleCategory(category.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] hover:bg-muted"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                                  checked
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border"
                                }`}
                              >
                                {checked ? <Check className="h-2 w-2" /> : null}
                              </span>
                              <span className="truncate">{category.name}</span>
                            </span>
                            <span className="text-[9px] text-muted-foreground">
                              {counts[category.id] || 0}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <p className="px-2 py-3 text-center text-[10px] text-muted-foreground">
                        No categories found
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-border px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCategories([])}
                      className="text-[10px] font-semibold text-muted-foreground hover:text-foreground"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoryOpen(false)}
                      className="rounded-md bg-primary px-2 py-1 text-[10px] font-bold text-primary-foreground"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {showProducts && selectedCategories.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-0.5 text-[10px] font-semibold text-muted-foreground">
              Selected categories
            </span>
            {selectedCategories.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => toggleCategory(id)}
                className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
              >
                {categoryName(id)}
                <X className="h-2.5 w-2.5" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelectedCategories([])}
              className="text-[10px] font-semibold text-muted-foreground underline"
            >
              Clear all
            </button>
          </div>
        ) : null}

        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              data-pos-search
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;

                const code = normalizeCode(search);
                const match =
                  findProductByCode(products, search) ||
                  (code && products.find((product) => normalizeCode(skuFor(product, categories)) === code));

                if (!match) return;

                event.preventDefault();
                handleAddProduct(match);
                onSearchChange("");
              }}
              placeholder={
                showTabs && catalogTab === "resources"
                  ? "Search resources..."
                  : `Search ${itemPluralLabel}...`
              }
              className="h-9 rounded-lg border-border bg-card pl-8 pr-14 text-[11px] shadow-sm"
            />
            <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
              <button
                type="button"
                onClick={onOpenBarcode}
                className="rounded-md p-1 transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                aria-label="Enter barcode"
                title="Barcode (F2)"
              >
                <ScanLine className="h-3.5 w-3.5" />
              </button>
              <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground sm:inline-block">
                F2
              </kbd>
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
        {showProducts && (
          <>
            {filtered.length === 0 ? (
              <div
                className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 text-center ${showTabs ? "h-40" : showResources ? "h-28" : "h-[45vh]"}`}
              >
                <PackageOpen className="h-9 w-9 text-muted-foreground/40" />
                <p className="mt-3 text-sm font-semibold text-muted-foreground">
                  No {itemPluralLabel} found
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Try another category or search term, or add a custom{" "}
                  {itemLabel}.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                {pagedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantity={cartQuantities[product.id] || 0}
                    onAdd={() => handleAddProduct(product)}
                    onQtyChange={onProductQtyChange}
                    blinkAdd={blinkAdd}
                  />
                ))}
              </div>
            )}
            {filtered.length > 0 && productTotalPages > 1 && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                <span>
                  Page{" "}
                  <span className="font-semibold text-foreground">
                    {safeCatalogPage}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-foreground">
                    {productTotalPages}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                    disabled={safeCatalogPage <= 1}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCatalogPage((p) => Math.min(productTotalPages, p + 1))
                    }
                    disabled={safeCatalogPage >= productTotalPages}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {showResourceGrid ? (
          <div
            className={showProducts ? "mt-5 border-t border-border pt-4" : ""}
          >
            <div className="mb-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Resources
              </span>
              <span>
                <strong className="font-semibold text-muted-foreground">
                  {filteredResources.length}
                </strong>{" "}
                available
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
              {pagedResources.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  quantity={cartQuantities[resource.id] || 0}
                  availability={resourceAvailability}
                  onAdd={() => onAddResource(resource)}
                  onQtyChange={onResourceQtyChange}
                  blinkAdd={blinkAdd}
                />
              ))}
            </div>
            {filteredResources.length > 0 && resourceTotalPages > 1 && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                <span>
                  Page{" "}
                  <span className="font-semibold text-foreground">
                    {safeCatalogPage}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-foreground">
                    {resourceTotalPages}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                    disabled={safeCatalogPage <= 1}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCatalogPage((p) => Math.min(resourceTotalPages, p + 1))
                    }
                    disabled={safeCatalogPage >= resourceTotalPages}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : hasResources && (!showTabs || catalogTab === "resources") ? (
          <div className="flex h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 text-center">
            <Armchair className="h-8 w-8 text-muted-foreground/40" />
            <p className="mt-2 text-sm font-semibold text-muted-foreground">
              No resources found
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try another search term.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function ResourceCard({
  resource,
  quantity,
  availability,
  onAdd,
  onQtyChange,
  blinkAdd = false,
}) {
  const price = Number(resource.price || 0);
  const image = parseArray(resource.images)[0];
  const Icon = RESOURCE_ICONS[resource.type] || Armchair;
  const typeLabel = String(resource.type || "resource")
    .replace(/_/g, " ")
    .trim();
  /*
   * `limit` is the unit count left after other bookings at this slot; the
   * cart's own quantity is shown as already consumed, so "available" is what
   * the operator can still add from here.
   */
  const limit = resourceAvailableLimit(resource, availability);
  const freeNow = Math.max(0, limit - quantity);
  const outOfStock = limit < 1;
  const atLimit = quantity >= limit;
  const meta = [typeLabel, resource.zone, `${freeNow} available`]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={`group relative flex min-h-[122px] flex-col overflow-hidden rounded-2xl border shadow-none transition hover:-translate-y-0.5 ${quantity > 0 ? "border-primary/30 bg-primary/5 ring-1 ring-primary/20 hover:border-primary/30" : "border-border bg-card hover:border-primary/20"}`}
    >
      <button
        type="button"
        disabled={outOfStock || atLimit}
        onClick={onAdd}
        className="flex h-full w-full flex-col text-left disabled:cursor-not-allowed disabled:opacity-55"
      >
        <div className="relative h-[62px] overflow-hidden bg-muted">
          {image ? (
            <img
              src={image}
              alt=""
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground/40">
              <Icon className="h-7 w-7" />
            </div>
          )}

          {quantity > 0 && (
            <>
              <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground shadow-none">
                {quantity}
              </span>
              <span className="absolute bottom-1.5 left-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground shadow-none">
                ×{quantity}
              </span>
            </>
          )}

          {outOfStock && (
            <span className="absolute inset-0 flex items-center justify-center bg-foreground/50 text-[10px] font-bold uppercase tracking-wider text-background">
              Out of stock
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col px-2.5 pb-2 pt-2">
          <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-foreground">
            {resource.name}
          </p>
          <p className="mt-0.5 line-clamp-1 text-[9px] capitalize text-muted-foreground">
            {meta}
          </p>
          <div className="mt-auto flex items-end justify-between gap-1 pt-1.5">
            <div className={`leading-none ${quantity > 0 ? "pr-14" : ""}`}>
              <span className="text-[13px] font-bold text-foreground">
                {inr(price * (quantity || 1))}
              </span>
              {quantity > 0 && (
                <span className="ml-1 text-[9px] text-muted-foreground">
                  {quantity} × {inr(price)}
                </span>
              )}
              {price <= 0 && (
                <span className="ml-1 text-[9px] text-muted-foreground">
                  no charge
                </span>
              )}
            </div>
            {quantity === 0 && !outOfStock && (
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition group-hover:bg-primary/90 ${blinkAdd ? "animate-pulse ring-2 ring-primary/40 ring-offset-1" : ""}`}
              >
                <Plus className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      </button>

      {quantity > 0 && (
        <div className="absolute bottom-1.5 right-1.5 flex items-center rounded-lg border border-primary/20 bg-card shadow-none">
          <button
            type="button"
            onClick={() => onQtyChange?.(resource.id, quantity - 1)}
            className="flex h-6 w-6 items-center justify-center rounded-l-lg text-muted-foreground hover:bg-primary/5"
            aria-label={`Remove one ${resource.name}`}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-5 text-center text-[11px] font-bold text-foreground">
            {quantity}
          </span>
          <button
            type="button"
            disabled={atLimit}
            onClick={() => onQtyChange?.(resource.id, quantity + 1)}
            className="flex h-6 w-6 items-center justify-center rounded-r-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Add one ${resource.name}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function ProductCard({
  product,
  quantity,
  onAdd,
  onQtyChange,
  blinkAdd = false,
}) {
  const price = productPrice(product);
  const original = Number(product.price || 0);
  const stock =
    product.stockQty === null || product.stockQty === undefined
      ? null
      : Number(product.stockQty);
  const outOfStock = stock !== null && stock <= 0;
  const image = parseArray(product.images)[0];

  return (
    <div
      className={`group relative flex min-h-[132px] flex-col overflow-hidden rounded-2xl border shadow-none transition hover:-translate-y-0.5 ${quantity > 0 ? "border-primary/30 bg-primary/5/50 ring-1 ring-primary/20" : "border-border bg-card hover:border-primary/20"}`}
    >
      <button
        type="button"
        disabled={outOfStock}
        onClick={onAdd}
        className="flex h-full w-full flex-col text-left disabled:cursor-not-allowed disabled:opacity-55 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      >
        <div className="relative h-[72px] overflow-hidden bg-muted">
          {image ? (
            <img
              src={image}
              alt=""
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-primary/30">
              {product.diet === "veg" ? (
                <Store className="h-7 w-7" />
              ) : (
                <ImageIcon className="h-7 w-7" />
              )}
            </div>
          )}

          {quantity > 0 && (
            <span className="absolute bottom-1.5 left-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground shadow-none">
              ×{quantity}
            </span>
          )}

          {Number(product.discountPrice) > 0 &&
            Number(product.discountPrice) < original && (
              <span className="absolute left-1.5 top-1.5 rounded-md bg-success px-1.5 py-0.5 text-[9px] font-bold text-success-foreground">
                {Math.round(
                  ((original - Number(product.discountPrice)) / original) * 100,
                )}
                % off
              </span>
            )}

          {outOfStock && (
            <span className="absolute inset-0 flex items-center justify-center bg-foreground/50 text-[10px] font-bold uppercase tracking-wider text-background">
              Out of stock
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col px-2.5 pb-2 pt-2">
          <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-foreground">
            {product.name}
          </p>
          <div className="mt-auto flex items-end justify-between gap-1 pt-1.5">
            <div className={`leading-none ${quantity > 0 ? "pr-14" : ""}`}>
              <span className="text-[13px] font-bold text-foreground">
                {inr(price)}
              </span>
              {Number(product.discountPrice) > 0 &&
                Number(product.discountPrice) < original && (
                  <span className="ml-1 text-[9px] text-muted-foreground line-through">
                    {inr(original)}
                  </span>
                )}
            </div>
            {quantity === 0 && (
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition group-hover:bg-primary/90 ${blinkAdd ? "animate-pulse ring-2 ring-primary/40 ring-offset-1" : ""}`}
              >
                <Plus className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      </button>

      {quantity > 0 && (
        <div className="absolute bottom-1.5 right-1.5 flex items-center rounded-lg border border-primary/20 bg-card shadow-none">
          <button
            type="button"
            onClick={() => onQtyChange?.(product.id, quantity - 1)}
            className="flex h-6 w-6 items-center justify-center rounded-l-lg text-muted-foreground hover:bg-primary/5"
            aria-label={`Remove one ${product.name}`}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-5 text-center text-[11px] font-bold text-foreground">
            {quantity}
          </span>
          <button
            type="button"
            onClick={() => onQtyChange?.(product.id, quantity + 1)}
            className="flex h-6 w-6 items-center justify-center rounded-r-lg bg-primary text-primary-foreground hover:bg-primary/90"
            aria-label={`Add one ${product.name}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
