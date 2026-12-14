"use client";

/* ============================================================
   FOOD & BEVERAGE  (menu + ordering)
   ============================================================

   Menu-first layout with categories, popular dishes and ordering.
*/

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  BedDouble,
  CalendarDays,
  ChevronRight,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Scissors,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Truck,
  Users,
  Wrench,
} from "lucide-react";
import { getTenantUrl } from "@/lib/business/navigation";
import {
  normalizePhone,
  openExternalUrl,
  whatsappNumber as waNumber,
} from "@/lib/core/phone";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import {
  LabelChips,
  filterByProductLabel,
} from "@/components/slug/common/product-label";
import {
  BookingButton,
  CategoryRail,
  ContactCard,
  Footer,
  Hero,
  ProductCard,
  QuickActions,
  SectionHeading,
  UpgradeNotice,
  fallbackColor,
  formatInr,
  useEntitlements,
} from "./shared/ui";

export function FoodTemplate({
  data,
  slug,
  quickAdd,
  previewMode,
  dietFilter,
  setDietFilter,
}) {
  const t = data?.tenant || {};
  const categories = data?.categories || [];
  const products = data?.products || [];
  const ent = useEntitlements(t);
  const { openProduct } = useStorefrontSession();

  const productLabel = resolveProductLabel(t);

  const [activeCat, setActiveCat] = useState("all");

  const catById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  );

  const available = useMemo(
    () =>
      filterByProductLabel(t, products, dietFilter)
        .filter((p) => p.available !== false)
        .map((p) => ({ ...p, cat: catById[p.categoryId]?.icon || "🍽️" })),
    [products, catById, dietFilter, t],
  );

  const shown = useMemo(
    () =>
      activeCat === "all"
        ? available
        : available.filter((p) => p.categoryId === activeCat),
    [available, activeCat],
  );

  const open = (p) => openProduct({ productId: p.id, catIcon: p.cat || "🍽️" });
  const add = (p) => {
    if (quickAdd) quickAdd(p, p.cat || "🍽️");
    else open(p);
  };

  const whatsapp = (message) => {
    if (!t.whatsappNumber) return;
    openExternalUrl(
      `https://wa.me/${waNumber(t.whatsappNumber)}?text=${encodeURIComponent(message)}`,
    );
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      <section className="relative">
        <Hero t={t} fallback="#b91c1c" />

        <QuickActions
          t={t}
          actions={[
            { icon: ShoppingBag, label: "Order", href: "#menu" },
            {
              icon: Truck,
              label: "Delivery",
              onClick: () =>
                whatsapp(`Hi ${t.name}, I would like to order for delivery.`),
            },
            {
              icon: CalendarDays,
              label: "Table",
              onClick: () =>
                ent.bookings
                  ? (window.location.href = getTenantUrl(slug, "/booking"))
                  : whatsapp(`Hi ${t.name}, I would like to book a table.`),
            },
            {
              icon: Phone,
              label: "Call",
              href: t.phone ? `tel:${normalizePhone(t.phone)}` : "#contact",
            },
          ]}
        />
      </section>

      <section
        id="menu"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-24 pt-12 md:px-8"
      >
        <SectionHeading
          eyebrow="Our menu"
          title={`Order from ${t.name}`}
          action={ent.bookings ? "Book a table" : undefined}
          actionHref={ent.bookings ? getTenantUrl(slug, "/booking") : undefined}
        />

        <CategoryRail
          slug={slug}
          categories={categories}
          activeId={activeCat}
          onSelect={setActiveCat}
        />

        {productLabel.enabled && (
          <LabelChips
            t={t}
            value={dietFilter}
            onChange={setDietFilter}
            className="mb-4"
          />
        )}

        {shown.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">
            The menu is being updated. Please check back soon.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p, index) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.02, 0.2) }}
              >
                <ProductCard
                  p={p}
                  t={t}
                  cta="View"
                  onOpen={open}
                  onAdd={add}
                  emoji="🍽️"
                />
              </motion.div>
            ))}
          </div>
        )}
      </section>

      <section
        id="contact"
        className="border-t border-slate-200 bg-white py-14"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-2 md:px-8">
          <div className="flex flex-col justify-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
              Order with us
            </p>
            <h2 className="mt-2 text-2xl font-black text-slate-900">
              {t.name}
            </h2>
            {t.tagline && (
              <p className="mt-3 text-sm leading-7 text-slate-500">
                {t.tagline}
              </p>
            )}

            {previewMode && ent.canBook && !ent.bookings && (
              <div className="mt-5">
                <UpgradeNotice
                  title="Table bookings need the Growth plan"
                  body="Customers can still order and message you on WhatsApp. Upgrade to take table reservations too."
                />
              </div>
            )}
          </div>

          <ContactCard t={t} />
        </div>
      </section>

      <Footer t={t} />
    </main>
  );
}
