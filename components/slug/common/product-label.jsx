"use client";

import { DietSymbol } from "./diet-symbol";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { normalizeProductValue } from "@/lib/catalog/product-types";

/*
 * Shared product-label UI. Everything reads the tenant's resolved
 * product label (lib/storefront/storefront-settings.js), so all surfaces agree:
 *
 *  - nothing renders while the label is disabled for the business type;
 *  - diet-kind values render the veg/nonveg symbol with the store's
 *    custom option name as its tooltip;
 *  - gender-kind values render a small text badge using the store's
 *    custom option names ("Unisex" stays fixed - it is not one of the
 *    two filterable labels).
 */

/** Display name for a stored value under the tenant's label config. */
export function productLabelValueText(tenant, value) {
  const label = resolveProductLabel(tenant);

  const normalized = normalizeProductValue(value, label.kind);

  if (label.kind === "diet") {
    return normalized === "veg" ? label.labels[0] : label.labels[1];
  }

  if (normalized === "men") return label.labels[0];
  if (normalized === "women") return label.labels[1];

  return "Unisex";
}

/**
 * Marker for a single product/order line. Returns null when the label is
 * disabled. Pass `className` to position it (cards use absolute
 * overlays; lists use it inline).
 */
export function ProductLabelMarker({ t, value, className = "" }) {
  const label = resolveProductLabel(t);

  if (!label.enabled) return null;

  if (label.kind === "gender") {
    return (
      <span
        className={[
          "inline-flex items-center rounded-full bg-white/90 px-1.5 py-0.5",
          "text-[9px] font-bold uppercase tracking-wide text-slate-700",
          "shadow-sm",
          className,
        ].join(" ")}
      >
        {productLabelValueText(t, value)}
      </span>
    );
  }

  const normalized = normalizeProductValue(value, "diet");

  return (
    <span
      className={[
        "inline-flex items-center gap-1 rounded-lg bg-white/90 px-1 py-1",
        "shadow-sm",
        className,
      ].join(" ")}
    >
      <DietSymbol
        diet={normalized}
        title={productLabelValueText(t, normalized)}
      />
    </span>
  );
}

/**
 * "All" + up to two label chips for the storefront filter. Renders
 * nothing while the label is disabled.
 */
export function LabelChips({ t, value = "all", onChange, className = "" }) {
  const label = resolveProductLabel(t);

  if (!label.enabled || typeof onChange !== "function") return null;

  const base =
    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition";

  const chipClass = (active) =>
    active
      ? "border-slate-900 bg-slate-900 text-white"
      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50";

  return (
    <div
      role="group"
      aria-label="Filter by product label"
      className={`flex flex-wrap items-center gap-2 ${className}`}
    >
      <button
        type="button"
        onClick={() => onChange("all")}
        aria-pressed={value === "all"}
        className={`${base} ${chipClass(value === "all")}`}
      >
        All
      </button>

      {label.options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={`${base} ${chipClass(value === option.value)}`}
        >
          {label.kind === "diet" && (
            <DietSymbol diet={option.value} title={option.label} />
          )}

          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Apply an active label filter to a product list. "all", a disabled
 * label or an empty filter returns the list unchanged; unisex services
 * match both men and women filters (same rule every template uses).
 */
export function filterByProductLabel(tenant, products, filter) {
  const label = resolveProductLabel(tenant);

  if (!label.enabled || !filter || filter === "all") return products;

  return (products || []).filter((product) => {
    const normalized = normalizeProductValue(product?.diet, label.kind);

    if (label.kind === "gender" && normalized === "unisex") return true;

    return normalized === filter;
  });
}
