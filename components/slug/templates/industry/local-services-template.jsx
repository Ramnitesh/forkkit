"use client";

/* ============================================================
   LOCAL SERVICES  (service list + quotes)
   ============================================================

   Straightforward service list with enquiry/quote entry points.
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
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import {
  LabelChips,
  filterByProductLabel,
} from "@/components/slug/common/product-label";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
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

export function LocalServicesTemplate({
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

  const catById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  );

  const services = useMemo(
    () =>
      filterByProductLabel(t, products, dietFilter)
        .filter((p) => p.available !== false)
        .map((p) => ({
          ...p,
          cat: catById[p.categoryId]?.name || p.cat || "",
        })),
    [products, catById, dietFilter, t],
  );

  const open = (p) => openProduct({ productId: p.id, catIcon: "🔧" });
  const add = (p) => {
    if (quickAdd) quickAdd(p, "🔧");
    else open(p);
  };

  const quote = () => {
    if (t.whatsappNumber) {
      openExternalUrl(
        `https://wa.me/${waNumber(t.whatsappNumber)}?text=${encodeURIComponent(
          `Hi ${t.name}, I would like a quote.`,
        )}`,
      );
      return;
    }

    document
      .getElementById("quote")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      <section className="relative">
        <Hero t={t} fallback="#1d4ed8" />

        <QuickActions
          t={t}
          actions={[
            { icon: Wrench, label: "Services", href: "#services" },
            {
              icon: CalendarDays,
              label: "Book",
              onClick: () =>
                ent.bookings
                  ? (window.location.href = getTenantUrl(slug, "/booking"))
                  : quote(),
            },
            { icon: MessageCircle, label: "Quote", onClick: quote },
            {
              icon: Phone,
              label: "Call",
              href: t.phone ? `tel:${normalizePhone(t.phone)}` : "#contact",
            },
          ]}
        />
      </section>

      <section
        id="services"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 pt-12 md:px-8"
      >
        <SectionHeading
          eyebrow="Services"
          title="What we can do for you"
          action="Request quote"
          onAction={quote}
        />

        {productLabel.enabled && (
          <LabelChips
            t={t}
            value={dietFilter}
            onChange={setDietFilter}
            className="mb-4"
          />
        )}

        {services.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Services are being added. Please check back soon.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((p, index) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.025, 0.2) }}
              >
                <ProductCard
                  p={p}
                  t={t}
                  cta="View"
                  onOpen={open}
                  onAdd={add}
                  emoji="🔧"
                  showRating={false}
                />
              </motion.div>
            ))}
          </div>
        )}
      </section>

      <section
        id="quote"
        className="scroll-mt-24 py-16 text-center text-white"
        style={{ backgroundColor: t.primaryColor || "#1d4ed8" }}
      >
        <div className="mx-auto max-w-2xl px-4">
          <h2 className="text-2xl font-black md:text-3xl">Get a free quote</h2>
          <p className="mt-2 text-white/80">
            Tell us what you need and we&apos;ll send an itemised quote on
            WhatsApp.
          </p>

          {t.whatsappNumber && (
            <Button
              size="lg"
              variant="secondary"
              className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={quote}
            >
              <MessageCircle className="h-5 w-5" />
              Send a quote request
            </Button>
          )}
        </div>
      </section>

      <Footer t={t} />
    </main>
  );
}
