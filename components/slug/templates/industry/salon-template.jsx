"use client";

/* ============================================================
   SALON, SPA, GROOMING & FITNESS  (service booking)
   ============================================================

   Service-first layout with specialists, service cards and a booking CTA.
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
  ProductLabelMarker,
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

export function SalonTemplate({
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

  const open = (p) => openProduct({ productId: p.id, catIcon: "💇" });

  const book = () => {
    if (ent.bookings) window.location.href = getTenantUrl(slug, "/booking");
    else if (t.whatsappNumber)
      openExternalUrl(
        `https://wa.me/${waNumber(t.whatsappNumber)}?text=${encodeURIComponent(
          `Hi ${t.name}, I would like to book an appointment.`,
        )}`,
      );
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      <section className="relative">
        <Hero t={t} fallback="#7e22ce" />

        <QuickActions
          t={t}
          actions={[
            { icon: Scissors, label: "Services", href: "#services" },
            { icon: CalendarDays, label: "Book", onClick: book },
            {
              icon: Sparkles,
              label: "Offers",
              href: "#offers",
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
        id="services"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-10 pt-12 md:px-8"
      >
        <SectionHeading
          eyebrow="Our services"
          title="Pick a service"
          action={ent.bookings ? "Book appointment" : undefined}
          actionHref={ent.bookings ? getTenantUrl(slug, "/booking") : undefined}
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
                <Card
                  role="button"
                  tabIndex={0}
                  aria-label={`Book ${p.name}`}
                  onClick={(event) => {
                    if (event.target.closest("button, a")) return;
                    book();
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault();
                      book();
                    }
                  }}
                  className="flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-xl"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900">
                        {p.name}
                      </h3>

                      <div className="mt-1">
                        <ProductLabelMarker t={t} value={p.diet} />
                      </div>
                      {p.cat && (
                        <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                          {p.cat}
                        </p>
                      )}
                    </div>

                    <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-black text-slate-900">
                      {formatInr(p.discountPrice || p.price)}
                    </span>
                  </div>

                  {p.description && (
                    <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                      {p.description}
                    </p>
                  )}

                  {p.variants?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.variants.slice(0, 4).map((v, vi) => (
                        <span
                          key={vi}
                          className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                        >
                          {v.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-auto flex items-center gap-2 pt-4">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                      onClick={() => open(p)}
                    >
                      Details
                    </Button>

                    <Button
                      size="sm"
                      className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

                      onClick={book}
                    >
                      {ent.bookings ? "Book" : "Enquire"}
                    </Button>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      <section
        id="offers"
        className="scroll-mt-24 py-14 text-white"
        style={{ backgroundColor: t.primaryColor || "#7e22ce" }}
      >
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-6 px-4 text-center md:flex-row md:px-8 md:text-left">
          <div>
            <h2 className="text-2xl font-black md:text-3xl">
              {ent.bookings ? "Reserve your spot" : "Prefer to talk first?"}
            </h2>
            <p className="mt-2 max-w-xl text-white/80 md:text-lg">
              {ent.bookings
                ? "Pick a time that suits you and we'll confirm on WhatsApp."
                : "Send us a message and we'll find a time that works for you."}
            </p>
          </div>

          <BookingButton
            slug={slug}
            t={t}
            ent={ent}
            previewMode={previewMode}
            label={ent.bookings ? "Book appointment" : "Message us"}
          />
        </div>
      </section>

      <section id="contact" className="scroll-mt-24 py-14">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-2 md:px-8">
          <div className="flex flex-col justify-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
              About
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
                  title="Appointments need the Growth plan"
                  body="Until then the Book button sends customers to WhatsApp. Upgrade to run the full booking flow."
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
