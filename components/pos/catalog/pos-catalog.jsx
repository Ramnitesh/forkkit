"use client";

import { useMemo } from "react";
import {
  Armchair,
  BedDouble,
  Car,
  ImageIcon,
  Minus,
  Monitor,
  PackageOpen,
  Plus,
  ScanLine,
  Search,
  Store,
  UtensilsCrossed,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  inr,
  parseArray,
  productMatchesCode,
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

export default function PosCatalog({
  products,
  categories,
  resources = [],
  resourceAvailability = {},
  search,
  onSearchChange,
  categoryId,
  onCategoryChange,
  bookingRecord = false,
  cartQuantities = {},
  onProductQtyChange,
  onAddProduct,
  onAddResource,
  onResourceQtyChange,
  onOpenBarcode,
  onOpenScanner,
  posConfig,
}) {
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      if (product.available === false) return false;
      if (categoryId !== "all" && product.categoryId !== categoryId) {
        return false;
      }
      if (!query) return true;

      return (
        String(product.name || "")
          .toLowerCase()
          .includes(query) ||
        String(product.description || "")
          .toLowerCase()
          .includes(query) ||
        String(product.barcode || "").includes(query)
      );
    });
  }, [products, categoryId, search]);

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

  const showResources = bookingRecord && filteredResources.length > 0;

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

  const productsInCart = useMemo(
    () =>
      products.filter((product) => Number(cartQuantities[product.id] || 0) > 0),
    [products, cartQuantities],
  );

  return (
    <section className="flex h-full min-h-0 flex-col bg-muted lg:h-auto lg:flex-1">
      <div className="space-y-2 border-b border-border bg-muted px-3 pb-2 pt-2 sm:px-4">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;

                const match = products.find((product) =>
                  productMatchesCode(product, search),
                );

                if (!match) return;

                event.preventDefault();
                handleAddProduct(match);
                onSearchChange("");
              }}
              placeholder="Search products..."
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-1 gap-1 overflow-x-auto pb-0.5">
            <CategoryChip
              active={categoryId === "all"}
              label="All"
              count={counts.all || 0}
              onClick={() => onCategoryChange("all")}
            />
            {categories.map((category) => (
              <CategoryChip
                key={category.id}
                active={categoryId === category.id}
                label={category.name}
                count={counts[category.id] || 0}
                onClick={() => onCategoryChange(category.id)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
        <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            <strong className="font-semibold text-muted-foreground">
              {filtered.length}
            </strong>{" "}
            products
          </span>
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 font-medium transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <ScanLine className="h-3.5 w-3.5" />
            Camera scan
          </button>
        </div>

        {filtered.length === 0 ? (
          <div
            className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 text-center ${showResources ? "h-28" : "h-[45vh]"}`}
          >
            <PackageOpen className="h-9 w-9 text-muted-foreground/40" />
            <p className="mt-3 text-sm font-semibold text-muted-foreground">
              No products found
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              Try another category or search term, or add a custom item.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {filtered.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                quantity={cartQuantities[product.id] || 0}
                onAdd={() => handleAddProduct(product)}
                onQtyChange={onProductQtyChange}
              />
            ))}
          </div>
        )}

        {showResources && (
          <div className="mt-5 border-t border-border pt-4">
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
              {filteredResources.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  quantity={cartQuantities[resource.id] || 0}
                  availability={resourceAvailability}
                  onAdd={() => onAddResource(resource)}
                  onQtyChange={onResourceQtyChange}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function CategoryChip({ active, label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold transition ${
        active
          ? "border-primary/20 bg-primary/10 text-primary"
          : "border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }`}
    >
      {label}
      <span
        className={`hidden rounded px-1 text-[9px] sm:inline-block ${
          active
            ? "bg-primary/20 text-primary"
            : "bg-muted text-muted-foreground"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

function ResourceCard({ resource, quantity, availability, onAdd, onQtyChange }) {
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
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition group-hover:bg-primary/90">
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

function ProductCard({ product, quantity, onAdd, onQtyChange }) {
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
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition group-hover:bg-primary/90">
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
