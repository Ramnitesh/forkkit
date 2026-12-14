"use client";

/* ============================================================
   SHARED INDUSTRY-TEMPLATE BUILDING BLOCKS
   ============================================================

   Pieces reused by two or more industry layouts. Each industry template
   lives in its own file under `industry/`; anything used by exactly one
   template stays with that template instead of being hoisted here.

   The layout components are colocated under ./industry/*.
*/

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  CalendarDays,
  ChevronRight,
  Heart,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Star,
} from "lucide-react";
import { supportsBookings, supportsOrders } from "@/lib/business/business-capabilities";
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { badgeList } from "@/lib/business/badges";
import { getGoogleMapsUrl, getTenantUrl } from "@/lib/business/navigation";
import { normalizePhone, whatsappNumber as waNumber } from "@/lib/core/phone";
import { ProductLabelMarker } from "@/components/slug/common/product-label";
import { formatInr } from "../../common/format-currency";

/*
 * Re-exported so each industry template imports all of its shared pieces from
 * one place. The implementation lives in templates/common/format-currency.js -
 * the old monolith had its own copy, which this replaces.
 */
export { formatInr };

/* ============================================================
   ENTITLEMENTS
============================================================ */

/**
 * What this storefront may show, resolved from the same inputs the
 * dashboard uses: the business template, the effective plan and the
 * active feature list (tenant.enabledModules, computed server-side by
 * getActiveFeatures).
 */
export function useEntitlements(tenant, ent) {
  return useMemo(() => {
    const template = String(tenant?.template || "").toLowerCase();
    const modules = Array.isArray(tenant?.enabledModules)
      ? tenant.enabledModules
      : [];

    const canBook = supportsBookings(template);
    /*
     * Template capability says "this kind of business can book"; the feature
     * says "this store has bookings switched on". Treating capability as
     * entitlement showed a booking CTA that only 403'd on submit.
     */
    const bookingsEntitled =
      ent?.bookings === true || modules.includes(BOOKINGS_KEY);

    return {
      template,
      canBook,
      bookings: bookingsEntitled,
      orders: supportsOrders(template) || canBook,
      has: (key) => modules.includes(key),
    };
  }, [tenant, ent]);
}

/* ============================================================
   SHARED BITS
============================================================ */

export function Hero({ t, fallback, children }) {
  return (
    <div className="relative h-[300px] w-full overflow-hidden md:h-[400px]">
      {t.banner ? (
        <img
          src={t.banner}
          alt={t.name}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="h-full w-full"
          style={{
            background: `linear-gradient(135deg, #0f172a 0%, ${t.primaryColor || fallback} 100%)`,
          }}
        />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 p-5 md:px-10 md:py-8">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-3xl font-black leading-tight text-white md:text-5xl">
            {t.name}
          </h1>

          {t.tagline && (
            <p className="mt-2 max-w-xl text-sm text-white/85 md:text-lg">
              {t.tagline}
            </p>
          )}

          {t.address && (
            <a
              href={getGoogleMapsUrl(t.name, t.address)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex items-start gap-2 text-xs text-white/75 hover:underline md:text-sm"
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{t.address}</span>
            </a>
          )}

          {children}
        </div>
      </div>
    </div>
  );
}

export function QuickActions({ t, actions }) {
  if (!actions?.length) return null;

  return (
    <div className="relative z-10 mx-auto -mt-7 max-w-6xl px-4 md:px-8">
      <div className="grid grid-cols-2 gap-2 rounded-3xl bg-white p-2 shadow-2xl sm:grid-cols-4 md:gap-3 md:p-3">
        {actions.map((a, i) => {
          const active = i === 0;
          const Icon = a.icon;
          const Wrapper = a.href ? "a" : "button";

          return (
            <Wrapper
              key={a.label}
              {...(a.href
                ? {
                    href: a.href,
                    ...(a.external
                      ? { target: "_blank", rel: "noopener noreferrer" }
                      : {}),
                  }
                : { type: "button", onClick: a.onClick })}
              className={`flex min-h-[76px] flex-col items-center justify-center rounded-2xl px-2 py-3 text-center transition hover:-translate-y-0.5 hover:shadow-md ${active ? "" : "border border-slate-100 bg-white"}`}
              style={
                active
                  ? {
                      backgroundColor: `${t.primaryColor || fallbackColor(t)}12`,
                      color: t.primaryColor || "#0f172a",
                    }
                  : undefined
              }
            >
              <Icon className="h-6 w-6" />
              <span
                className={`mt-1.5 text-xs font-bold md:text-sm ${active ? "" : "text-slate-900"}`}
              >
                {a.label}
              </span>
            </Wrapper>
          );
        })}
      </div>
    </div>
  );
}

export function fallbackColor(t) {
  return t?.primaryColor || "#ea580c";
}

export function SectionHeading({
  eyebrow,
  title,
  action,
  actionHref,
  onAction,
  id,
}) {
  return (
    <div
      id={id}
      className="mb-6 flex flex-wrap items-end justify-between gap-3 scroll-mt-24"
    >
      <div>
        {eyebrow && (
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">
          {title}
        </h2>
      </div>

      {action &&
        (actionHref ? (
          <Button asChild variant="outline" size="sm">
            <a href={actionHref}>
              {action}
              <ChevronRight className="h-4 w-4" />
            </a>
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={onAction}>
            {action}
            <ChevronRight className="h-4 w-4" />
          </Button>
        ))}
    </div>
  );
}

export function CategoryRail({ slug, categories, activeId, onSelect }) {
  if (!categories?.length) return null;

  return (
    <div className="sticky top-0 z-20 -mx-4 mb-5 flex gap-2 overflow-x-auto border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:mx-0 md:rounded-2xl md:border">
      <button
        type="button"
        onClick={() => onSelect?.("all")}
        className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${activeId === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
      >
        All
      </button>

      {categories.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onSelect?.(c.id)}
          className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${activeId === c.id ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
        >
          {c.icon ? `${c.icon} ` : ""}
          {c.name}
        </button>
      ))}
    </div>
  );
}

export function Rating({ value }) {
  if (!value) return null;

  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
      <Star className="h-3 w-3 fill-current" />
      {Number(value).toFixed(1)}
    </span>
  );
}

export function ProductCard({
  p,
  t,
  cta,
  onOpen,
  onAdd,
  emoji,
  showRating = true,
  qty = 0,
  onIncrement,
  onDecrement,
  wishlisted = false,
  onToggleWish,
}) {
  const price = p.discountPrice || p.price;
  const hasDiscount = p.discountPrice && p.price && p.discountPrice < p.price;
  const badges = badgeList(p.badges);

  /*
   * A variant name alone ("Size") says nothing about what can actually be
   * ordered. Show the first few option labels as well, with a count for the
   * rest, so the card hints at the choices without becoming a second PDP.
   */
  const variantSummaries = (p.variants || []).slice(0, 3).map((variant) => {
    const options = (variant.options || [])
      .map((option) => option?.label)
      .filter(Boolean);

    return { name: variant.name, options };
  });

  const needsDetails = Boolean(
    p?.variants?.length || p?.addons?.length || p?.allowCakeMessage,
  );

  /*
   * Stock is only meaningful when the business tracks it (retail). A null /
   * undefined count means the product is always orderable, so food and
   * services are unaffected.
   */
  const tracked = p.stockQty !== null && p.stockQty !== undefined;

  const stockCount = tracked ? Number(p.stockQty) : null;

  const outOfStock = tracked && stockCount <= 0;

  const lowStock = tracked && stockCount > 0 && stockCount <= 3;

  function handleCardClick(event) {
    if (event.target.closest("button, a, input, textarea, select")) return;
    onOpen(p);
  }

  function handleCardKeyDown(event) {
    if (
      event.target === event.currentTarget &&
      (event.key === "Enter" || event.key === " ")
    ) {
      event.preventDefault();
      onOpen(p);
    }
  }

  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`View ${p.name}`}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl ${outOfStock ? "opacity-90" : ""}`}
    >
      <button
        type="button"
        onClick={() => onOpen(p)}
        className="relative h-44 w-full shrink-0 overflow-hidden bg-slate-100 p-2 text-left"
        aria-label={`View ${p.name}`}
      >
        {p.images && p.images[0] ? (
          <img
            src={p.images[0]}
            alt={p.name}
            className={`h-full w-full object-contain ${outOfStock ? "grayscale" : ""}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl">
            {emoji}
          </div>
        )}

        {outOfStock && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/55">
            <span className="rounded-full bg-slate-900/85 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
              Out of stock
            </span>
          </span>
        )}

        {badges.length > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-black/75 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-white">
            {badges.join(" · ")}
          </span>
        )}

        {hasDiscount && (
          <span className="absolute bottom-3 left-3 rounded-full bg-emerald-500 px-2 py-1 text-[8px] font-bold text-white">
            {Math.round(100 - (p.discountPrice / p.price) * 100)}% OFF
          </span>
        )}
      </button>

      {onToggleWish && (
        <button
          type="button"
          onClick={() => onToggleWish(p)}
          aria-label={
            wishlisted
              ? `Remove ${p.name} from wishlist`
              : `Save ${p.name} to wishlist`
          }
          aria-pressed={wishlisted}
          className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:bg-white"
        >
          <Heart
            className={`h-4 w-4 ${wishlisted ? "fill-rose-500 text-rose-500" : "text-slate-500"}`}
          />
        </button>
      )}

      <div className="flex flex-1 flex-col p-3">
        {/*
          The whole info block opens the product too, not just the image and
          the trailing button - on a phone the card itself is the target, so
          the card is the affordance.
        */}
        <button
          type="button"
          onClick={() => onOpen(p)}
          className="block w-full text-left"
          aria-label={`View ${p.name}`}
          tabIndex={-1}
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
            {showRating && <Rating value={p.rating} />}
          </div>

          <ProductLabelMarker t={t} value={p.diet} className="mt-1.5 w-fit" />

          {p.description && (
            <p className="mt-1 line-clamp-2 text-xs text-slate-500">
              {p.description}
            </p>
          )}

          {variantSummaries.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {variantSummaries.map((variant, vi) => (
                <span
                  key={vi}
                  className="max-w-full rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                  title={variant.options.join(", ")}
                >
                  {variant.name}
                  {variant.options.length > 0 && (
                    <span className="font-normal">
                      : {variant.options.slice(0, 3).join(", ")}
                    </span>
                  )}
                  {variant.options.length > 3 && (
                    <span className="font-normal">
                      {" "}
                      +{variant.options.length - 3}
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}
        </button>

        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="flex min-w-0 flex-col">
            <span className="text-base font-black leading-tight text-slate-900">
              {formatInr(price)}
            </span>
            {hasDiscount && (
              <span className="text-xs leading-tight text-slate-400 line-through">
                {formatInr(p.price)}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onAdd && !outOfStock && qty > 0 && onIncrement && onDecrement ? (
              <div className="flex items-center rounded-full border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => onDecrement(p)}
                  aria-label={`Remove one ${p.name}`}
                  className="grid h-7 w-7 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[1.25rem] text-center text-xs font-bold text-slate-900">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => onIncrement(p)}
                  aria-label={`Add one ${p.name}`}
                  className="grid h-7 w-7 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              onAdd &&
              !outOfStock && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-[10px] font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  onClick={() => onAdd(p)}
                >
                  {needsDetails ? "Select" : "Add"}
                </Button>
              )
            )}

            <Button
              size="sm"
              className="hidden h-8 px-3 text-[10px] font-bold md:inline-flex border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => onOpen(p)}
            >
              {outOfStock ? "View" : cta}
            </Button>
          </div>
        </div>

        {lowStock && (
          <p className="mt-2 text-[10px] font-bold text-amber-600">
            Only {stockCount} left
          </p>
        )}
      </div>
    </Card>
  );
}

export function Footer({ t }) {
  return (
    <footer className="border-t border-slate-200 bg-stone-50 py-8 text-center">
      <p className="text-sm text-slate-400">
        © {new Date().getFullYear()} {t.name}. All rights reserved.
      </p>
    </footer>
  );
}

export function ContactCard({ t }) {
  return (
    <div className="rounded-3xl bg-slate-950 p-6 text-white">
      <h3 className="text-lg font-bold">Get in touch</h3>
      <p className="mt-2 text-sm text-white/60">
        Have a question? Message us on WhatsApp and we&apos;ll reply right away.
      </p>

      <div className="mt-4 space-y-2">
        {t.whatsappNumber && (
          <a
            href={`https://wa.me/${waNumber(t.whatsappNumber)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>
        )}

        {t.phone && (
          <a
            href={`tel:${normalizePhone(t.phone)}`}
            className="flex items-center gap-2 rounded-xl /10 px-4 py-3 text-sm font-semibold transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <Phone className="h-4 w-4" />
            Call {t.phone}
          </a>
        )}

        {t.address && (
          <a
            href={getGoogleMapsUrl(t.name, t.address)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-start gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm hover:underline"
          >
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t.address}</span>
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * Owner-facing hint, only shown while previewing a template in the
 * dashboard. Customers never see it; on a live storefront a locked
 * feature is simply replaced by the WhatsApp fallback instead.
 */
export function UpgradeNotice({ title, body }) {
  return (
    <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-amber-800/80">{body}</p>
    </div>
  );
}

/*
 * The booking entry point for a storefront. When the plan includes
 * bookings this links to the real flow; otherwise it degrades to a
 * WhatsApp enquiry so a customer never hits a dead form.
 */
export function BookingButton({
  slug,
  t,
  ent,
  label = "Book now",
  previewMode,
}) {
  if (ent.bookings) {
    return (
      <Button asChild size="lg">
        <a href={getTenantUrl(slug, "/booking")}>
          <CalendarDays className="h-5 w-5" />
          {label}
        </a>
      </Button>
    );
  }

  const message = encodeURIComponent(
    `Hi ${t.name}, I would like to make a booking.`,
  );

  return (
    <Button asChild size="lg" variant={previewMode ? "secondary" : "default"}>
      <a
        href={
          t.whatsappNumber
            ? `https://wa.me/${waNumber(t.whatsappNumber)}?text=${message}`
            : getTenantUrl(slug, "/booking")
        }
        target={t.whatsappNumber ? "_blank" : undefined}
        rel={t.whatsappNumber ? "noopener noreferrer" : undefined}
      >
        <CalendarDays className="h-5 w-5" />
        {label}
      </a>
    </Button>
  );
}
