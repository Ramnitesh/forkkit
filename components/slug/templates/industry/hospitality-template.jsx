"use client";

/* ============================================================
   HOSPITALITY  (coworking / community spaces)
   ============================================================

   Space-and-plans layout for coworking and community venues.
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

export function HospitalityTemplate({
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

  const spaces = useMemo(
    () =>
      filterByProductLabel(t, products, dietFilter).map((p) => ({
        ...p,
        cat: catById[p.categoryId]?.name || p.cat || "",
      })),
    [products, catById, dietFilter, t],
  );

  const open = (p) => openProduct({ productId: p.id, catIcon: "🏢" });

  const tour = () => {
    if (ent.bookings) window.location.href = getTenantUrl(slug, "/booking");
    else if (t.whatsappNumber)
      openExternalUrl(
        `https://wa.me/${waNumber(t.whatsappNumber)}?text=${encodeURIComponent(
          `Hi ${t.name}, I would like to book a tour.`,
        )}`,
      );
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      <section className="relative">
        <Hero t={t} fallback="#1e293b" />

        <QuickActions
          t={t}
          actions={[
            { icon: BedDouble, label: "Spaces", href: "#spaces" },
            { icon: Users, label: "Meeting rooms", href: "#spaces" },
            { icon: CalendarDays, label: "Book a tour", onClick: tour },
            {
              icon: Phone,
              label: "Contact",
              href: t.phone ? `tel:${normalizePhone(t.phone)}` : "#contact",
            },
          ]}
        />
      </section>

      <section
        id="spaces"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-16 pt-12 md:px-8"
      >
        <SectionHeading eyebrow="Accommodation" title="Available spaces" />

        {productLabel.enabled && (
          <LabelChips
            t={t}
            value={dietFilter}
            onChange={setDietFilter}
            className="mb-4"
          />
        )}

        {spaces.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Spaces are being added. Please check back soon.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {spaces.map((p, index) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.03, 0.2) }}
              >
                <ProductCard p={p} t={t} cta="Book" onOpen={open} emoji="🏢" />
              </motion.div>
            ))}
          </div>
        )}
      </section>

      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
            Host your event
          </p>
          <div className="mt-3 rounded-2xl bg-slate-50 p-5">
            <p className="text-sm font-medium text-slate-800">
              {t.name} can host your corporate, private or celebration event.
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Message us to discuss the space, dates and requirements.
            </p>

            <div className="mt-4">
              <BookingButton
                slug={slug}
                t={t}
                ent={ent}
                previewMode={previewMode}
                label="Book a tour"
              />
            </div>
          </div>
        </div>
      </section>

      <Footer t={t} />
    </main>
  );
}
