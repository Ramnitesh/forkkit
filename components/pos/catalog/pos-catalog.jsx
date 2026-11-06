"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Armchair,
  BedDouble,
  Bike,
  Car,
  Check,
  ImageIcon,
  Monitor,
  PackageOpen,
  Plus,
  ScanLine,
  Search,
  ShoppingBag,
  Store,
  UtensilsCrossed,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  inr,
  parseArray,
  productMatchesCode,
  productPrice,
} from "@/components/pos/shared/pos-utils";

const FULFILLMENT = [
  { id: "dine-in", label: "Dine In", icon: UtensilsCrossed },
  { id: "pickup", label: "Pickup", icon: ShoppingBag },
  { id: "delivery", label: "Delivery", icon: Bike },
];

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
  search,
  onSearchChange,
  categoryId,
  onCategoryChange,
  mode,
  bookingRecord = false,
  onModeChange,
  supportsDelivery,
  cartQuantities = {},
  onAddProduct,
  onAddResource,
  onCustomItem,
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
   * A product that carries add-ons is not added on the first tap: the
   * register has to know which extras the guest picked, so the card opens
   * a short options sheet and the confirmed add-ons ride on the cart line.
   */
  const [optionProduct, setOptionProduct] = useState(null);

  const handleAddProduct = (product) => {
    if (Array.isArray(product?.addons) && product.addons.length > 0) {
      setOptionProduct(product);
      return;
    }

    onAddProduct(product);
  };

  const confirmProductOptions = (addons) => {
    if (!optionProduct) return;

    onAddProduct(optionProduct, { addons });
    setOptionProduct(null);
  };

  const counts = useMemo(() => {
    const available = products.filter((product) => product.available !== false);
    const result = { all: available.length };

    for (const product of available) {
      const key = product.categoryId || "uncategorised";
      result[key] = (result[key] || 0) + 1;
    }

    return result;
  }, [products]);

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-slate-50">
      <div className="space-y-3 border-b border-slate-200/80 bg-slate-50 px-3 pb-3 pt-3 sm:px-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
                onAddProduct(match);
                onSearchChange("");
              }}
              placeholder="Search products, services, resources..."
              className="h-10 rounded-xl border-slate-200 bg-white pl-9 pr-20 shadow-sm"
            />
            <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
              <button
                type="button"
                onClick={onOpenBarcode}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Enter barcode"
                title="Barcode (F2)"
              >
                <ScanLine className="h-4 w-4" />
              </button>
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-semibold text-slate-400">
                F2
              </kbd>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="h-10 shrink-0 gap-1.5 rounded-xl border-slate-200 bg-white"
            onClick={onCustomItem}
          >
            <Plus className="h-4 w-4" />
            Custom item
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {posConfig?.showModes !== false && (
            <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              {(posConfig?.modes
                ? FULFILLMENT.filter((f) => posConfig.modes.includes(f.id))
                : FULFILLMENT
              ).map((item) => {
                const Icon = item.icon;
                const disabled = item.id === "delivery" && !supportsDelivery;

                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onModeChange(item.id)}
                    className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition ${
                      mode === item.id
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                    } disabled:cursor-not-allowed disabled:opacity-35`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          <span className="hidden h-5 w-px bg-slate-200 sm:block" />

          <div className="flex flex-1 gap-1.5 overflow-x-auto pb-0.5">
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
        <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            <strong className="font-semibold text-slate-700">
              {filtered.length}
            </strong>{" "}
            products
          </span>
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 font-medium text-slate-500 transition hover:bg-white hover:text-slate-800"
          >
            <ScanLine className="h-3.5 w-3.5" />
            Camera scan
          </button>
        </div>

        {filtered.length === 0 ? (
          <div
            className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 text-center ${
              showResources ? "h-28" : "h-[45vh]"
            }`}
          >
            <PackageOpen className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              No products found
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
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
              />
            ))}
          </div>
        )}

        {showResources && (
          <div className="mt-5 border-t border-slate-200 pt-4">
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                Resources
              </span>
              <span>
                <strong className="font-semibold text-slate-700">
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
                  onAdd={() => onAddResource(resource)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <PosAddonDialog
        product={optionProduct}
        onOpenChange={(open) => {
          if (!open) setOptionProduct(null);
        }}
        onAdd={confirmProductOptions}
      />
    </section>
  );
}

function PosAddonDialog({ product, onOpenChange, onAdd }) {
  const [picked, setPicked] = useState({});

  useEffect(() => {
    if (product) setPicked({});
  }, [product]);

  const addons = Array.isArray(product?.addons) ? product.addons : [];
  const selectedAddons = addons.filter(
    (addon, index) => picked[addon.id || `addon-${index}`],
  );
  const total =
    productPrice(product) +
    selectedAddons.reduce((sum, addon) => sum + Number(addon.price || 0), 0);

  return (
    <Dialog open={Boolean(product)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Add {product?.name || "item"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-1.5">
          {addons.map((addon, index) => {
            const key = addon.id || `addon-${index}`;
            const active = Boolean(picked[key]);

            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  setPicked((current) => ({
                    ...current,
                    [key]: !current[key],
                  }))
                }
                className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? "border-orange-300 bg-orange-50"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    active
                      ? "border-orange-500 bg-orange-500 text-white"
                      : "border-slate-300 bg-white text-transparent"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700">
                  {addon.name}
                </span>
                <span className="shrink-0 text-xs font-bold text-slate-900">
                  {Number(addon.price || 0) > 0
                    ? `+${inr(addon.price)}`
                    : "Free"}
                </span>
              </button>
            );
          })}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="bg-slate-900 text-white hover:bg-slate-800"
            onClick={() =>
              onAdd(
                selectedAddons.map((addon) => ({
                  name: addon.name,
                  price: Number(addon.price || 0),
                })),
              )
            }
          >
            Add {inr(total)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CategoryChip({ active, label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition ${
        active
          ? "border-orange-200 bg-orange-50 text-orange-700"
          : "border-transparent bg-transparent text-slate-500 hover:border-slate-200 hover:bg-white hover:text-slate-800"
      }`}
    >
      {label}
      <span
        className={`rounded-md px-1 text-[9px] ${
          active
            ? "bg-orange-100 text-orange-600"
            : "bg-slate-100 text-slate-400"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

function ResourceCard({ resource, quantity, onAdd }) {
  const price = Number(resource.price || 0);
  const image = parseArray(resource.images)[0];
  const Icon = RESOURCE_ICONS[resource.type] || Armchair;
  const typeLabel = String(resource.type || "resource")
    .replace(/_/g, " ")
    .trim();
  const meta = [typeLabel, resource.zone].filter(Boolean).join(" · ");

  return (
    <button
      type="button"
      onClick={onAdd}
      className="group relative flex min-h-[122px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-md"
    >
      <div className="relative h-[62px] overflow-hidden bg-gradient-to-br from-sky-50 via-indigo-50 to-slate-100">
        {image ? (
          <img
            src={image}
            alt=""
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sky-300">
            <Icon className="h-7 w-7" />
          </div>
        )}

        {quantity > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-bold text-white shadow">
            {quantity}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-2.5 pb-2 pt-2">
        <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-800">
          {resource.name}
        </p>
        <p className="mt-0.5 line-clamp-1 text-[9px] capitalize text-slate-400">
          {meta}
        </p>
        <div className="mt-auto flex items-end justify-between gap-1 pt-1.5">
          <div className="leading-none">
            <span className="text-[13px] font-bold text-slate-900">
              {inr(price)}
            </span>
            {price <= 0 && (
              <span className="ml-1 text-[9px] text-slate-400">no charge</span>
            )}
          </div>
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-white transition group-hover:bg-sky-500">
            <Plus className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </button>
  );
}

function ProductCard({ product, quantity, onAdd }) {
  const price = productPrice(product);
  const original = Number(product.price || 0);
  const stock =
    product.stockQty === null || product.stockQty === undefined
      ? null
      : Number(product.stockQty);
  const outOfStock = stock !== null && stock <= 0;
  const image = parseArray(product.images)[0];

  return (
    <button
      type="button"
      disabled={outOfStock}
      onClick={onAdd}
      className="group relative flex min-h-[132px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-55"
    >
      <div className="relative h-[72px] overflow-hidden bg-gradient-to-br from-orange-50 via-rose-50 to-slate-100">
        {image ? (
          <img
            src={image}
            alt=""
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-orange-200">
            {product.diet === "veg" ? (
              <Store className="h-7 w-7" />
            ) : (
              <ImageIcon className="h-7 w-7" />
            )}
          </div>
        )}

        {quantity > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-white shadow">
            {quantity}
          </span>
        )}

        {Number(product.discountPrice) > 0 &&
          Number(product.discountPrice) < original && (
            <span className="absolute left-1.5 top-1.5 rounded-md bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
              {Math.round(
                ((original - Number(product.discountPrice)) / original) * 100,
              )}
              % off
            </span>
          )}

        {outOfStock && (
          <span className="absolute inset-0 flex items-center justify-center bg-slate-900/50 text-[10px] font-bold uppercase tracking-wider text-white">
            Out of stock
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-2.5 pb-2 pt-2">
        <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-800">
          {product.name}
        </p>
        <div className="mt-auto flex items-end justify-between gap-1 pt-1.5">
          <div className="leading-none">
            <span className="text-[13px] font-bold text-slate-900">
              {inr(price)}
            </span>
            {Number(product.discountPrice) > 0 &&
              Number(product.discountPrice) < original && (
                <span className="ml-1 text-[9px] text-slate-400 line-through">
                  {inr(original)}
                </span>
              )}
          </div>
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-white transition group-hover:bg-orange-500">
            <Plus className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </button>
  );
}
