"use client";

/* The content sections of an industry landing page. */

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ArrowRight,
  CalendarDays,
  MessageCircle,
  Rocket,
  Shield,
  ShoppingBag,
  Store,
  Users,
  Zap,
} from "lucide-react";
import { getTenantUrl } from "@/lib/business/navigation";
import { getDemoFallbacks } from "@/lib/storefront/demo-fallbacks";

export function Marquee({ items }) {
  return (
    <section className="overflow-hidden border-y border-white/10 bg-black/40 py-6">
      <div className="flex gap-10 whitespace-nowrap animate-marquee">
        {[...items, ...items, ...items].map((item, index) => (
          <div
            key={`${item.label}-${index}`}
            className="inline-flex shrink-0 items-center gap-2 text-base text-white/50"
          >
            <span className="text-2xl">{item.icon}</span>
            <span className="font-medium">{item.label}</span>
            <span className="ml-6 text-white/20">•</span>
          </div>
        ))}
      </div>
    </section>
  );
}

const STEP_ICON_COMPONENTS = {
  Rocket,
  Store,
  CalendarDays,
  Users,
  ShoppingBag,
  Zap,
  MessageCircle,
};

export function Steps({ config }) {
  return (
    <section id="features" className="container mx-auto px-6 py-14 md:py-24">
      <h2 className="text-center text-3xl font-black leading-tight md:text-5xl">
        {config.steps.title}
        <br />
        <span className="text-primary">{config.steps.titleAccent}</span>
      </h2>

      <div className="mt-8 grid grid-cols-2 gap-3 md:mt-16 md:grid-cols-4 md:gap-5">
        {config.steps.items.map((step, index) => {
          const Icon = STEP_ICON_COMPONENTS[step.icon] || MessageCircle;

          return (
            <motion.div
              key={step.n}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              whileHover={{ y: -10, rotateX: 6, rotateY: -4 }}
              style={{
                transformPerspective: 800,
                transformStyle: "preserve-3d",
              }}
            >
              <Card className="h-full border-white/10 bg-white/5 p-4 backdrop-blur-md transition-all hover:border-white/30 md:p-6">
                <div className="text-primary text-3xl font-black md:text-5xl">
                  {step.n}
                </div>
                <Icon className="mt-3 h-6 w-6 text-primary md:mt-4 md:h-7 md:w-7" />
                <div className="mt-2 text-base font-bold text-white md:mt-3 md:text-lg">
                  {step.title}
                </div>
                <div className="mt-1 text-xs text-white/60 md:text-sm">
                  {step.desc}
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

export function WhatsAppDemo({ config }) {
  return (
    <section className="container mx-auto px-6 py-14 md:py-24">
      <div className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
        <div>
          <h2 className="text-3xl font-black leading-tight md:text-5xl">
            {config.whatsapp.title}
            <br />
            <span className="text-primary">{config.whatsapp.titleAccent}</span>
          </h2>

          <p className="mt-4 text-lg text-white/70">
            {config.whatsapp.description}
          </p>

          <ul className="mt-6 space-y-3 text-white/80">
            {config.whatsapp.bullets.map((bullet) => (
              <li key={bullet} className="flex gap-2">
                <Shield className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                {bullet}
              </li>
            ))}
          </ul>
        </div>

        <motion.div
          whileHover={{ rotateY: -6, rotateX: 4 }}
          style={{
            transformPerspective: 1000,
            transformStyle: "preserve-3d",
          }}
          className="relative"
        >
          <div className="absolute -inset-6 rounded-full bg-gradient-to-br from-green-500/30 to-emerald-400/10 blur-3xl" />
          <Card className="relative border-0 bg-white p-5 text-neutral-900 shadow-2xl">
            <div className="flex items-center gap-2 border-b pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-green-500 text-xs font-bold text-white">
                WA
              </div>
              <div>
                <div className="text-sm font-semibold">WhatsApp Business</div>
                <div className="text-xs text-neutral-500">New customer</div>
              </div>
            </div>
            <div className="mt-3 whitespace-pre-wrap font-mono text-xs leading-relaxed text-neutral-700">
              {config.whatsapp.message}
            </div>
          </Card>
        </motion.div>
      </div>
    </section>
  );
}

export function Intro({ config }) {
  if (!config.intro) return null;

  const { heading, paragraphs } = config.intro;

  return (
    <section className="container mx-auto px-6 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        {heading && (
          <h2 className="text-3xl font-black leading-tight md:text-4xl">
            {heading}
          </h2>
        )}

        <div className="mt-5 space-y-4 text-base leading-7 text-white/65">
          {paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FAQ({ config }) {
  if (!config.faq?.items?.length) return null;

  return (
    <section className="container mx-auto px-6 py-12 md:py-16">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-center text-3xl font-black md:text-4xl">
          {config.faq.title || "Frequently asked questions"}
        </h2>

        <div className="mt-10 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/5">
          {config.faq.items.map((item) => (
            <details key={item.q} className="group p-5">
              <summary className="cursor-pointer list-none text-sm font-semibold text-white md:text-base [&::-webkit-details-marker]:hidden">
                <span className="flex items-start justify-between gap-4">
                  {item.q}
                  <span className="mt-0.5 shrink-0 text-primary transition group-open:rotate-45">
                    +
                  </span>
                </span>
              </summary>
              <p className="mt-3 text-sm leading-6 text-white/60">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Related({ config }) {
  if (!config.related?.links?.length) return null;

  return (
    <section className="container mx-auto px-6 py-12 md:py-16">
      <div className="mx-auto max-w-4xl">
        <h2 className="text-center text-3xl font-black md:text-4xl">
          {config.related.title || "Explore Indocia"}
        </h2>

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {config.related.links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-sm text-white/70 transition hover:border-primary/40 hover:bg-white/10"
            >
              {link.icon && <span className="text-xl">{link.icon}</span>}
              <span className="font-medium">{link.label}</span>
              <ArrowRight className="ml-auto h-4 w-4 opacity-40 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Demos({ config, tenants }) {
  const limit = config.demos.limit || 4;
  // The curated, industry-relevant demo set for this page. Live tenants are
  // only allowed in if they belong to it, so e.g. the bakery page can never
  // render a salon card just because the API returned one.
  const allowed = getDemoFallbacks(config.slug);
  const allowedSlugs = new Set(allowed.map((demo) => demo.slug));
  const live = tenants.filter(
    (tenant) => tenant && tenant.slug && allowedSlugs.has(tenant.slug),
  );
  const seen = new Set(live.map((tenant) => tenant.slug));
  const fillers = allowed.filter((fallback) => !seen.has(fallback.slug));
  const demos = [...live, ...fillers].slice(0, limit);

  return (
    <section id="demos" className="container mx-auto px-6 py-14 md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-black md:text-5xl">
          {config.demos.title}
        </h2>
        <p className="mt-3 text-white/70">{config.demos.description}</p>
      </div>

      {demos.length > 0 ? (
        <div className="mx-auto mt-8 grid max-w-6xl grid-cols-2 gap-3 md:mt-12 lg:grid-cols-4 lg:gap-5">
          {demos.map((tenant, index) => (
            <motion.div
              key={tenant.slug}
              className={index >= 2 ? "hidden sm:block" : undefined}
              whileHover={{ y: -8, rotateY: -4 }}
              style={{
                transformPerspective: 800,
                transformStyle: "preserve-3d",
              }}
            >
              <Link href={getTenantUrl(tenant.slug)}>
                <Card className="cursor-pointer overflow-hidden border-white/10 bg-white/5 transition-all hover:border-white/40">
                  <div
                    className="relative h-32 md:h-44"
                    style={{
                      backgroundImage: `url(${tenant.banner})`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <div className="text-[10px] uppercase tracking-wider opacity-70">
                        {tenant.slug}.indocia.in
                      </div>
                      <div className="text-lg font-bold">{tenant.name}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 text-xs text-white/60">
                    <span className="line-clamp-1">
                      {tenant.tagline || "Online storefront"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  </div>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="mx-auto mt-12 max-w-xl rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-sm text-white/50">
          {config.demos.emptyText}
        </div>
      )}
    </section>
  );
}

export function CTA({ config }) {
  return (
    <section className="container mx-auto px-6 py-14 md:py-24">
      <motion.div
        whileHover={{ rotateX: 2, scale: 1.01 }}
        style={{ transformPerspective: 1000 }}
      >
        <Card className="relative overflow-hidden border-0 bg-primary text-primary-foreground p-8 text-center text-white md:p-14">
          <div className="absolute -right-32 -top-32 h-80 w-80 rounded-full bg-white/20 blur-3xl" />
          <div className="absolute -bottom-32 -left-32 h-80 w-80 rounded-full bg-black/20 blur-3xl" />

          <div className="relative">
            <motion.div
              animate={{ y: [0, -8, 0], rotate: [-4, 4, -4] }}
              transition={{ duration: 3, repeat: Infinity }}
              className="mb-4 text-5xl md:text-6xl"
            >
              {config.cta.emoji}
            </motion.div>

            <h2 className="text-3xl font-black md:text-5xl">
              {config.cta.title}
            </h2>

            <p className="mt-3 text-base opacity-90 md:text-lg">
              {config.cta.description}
            </p>

            <Link href={config.primaryHref || "/signup"}>
              <Button
                size="lg"
                variant="secondary"
                className="mt-8 h-12 px-8 text-base shadow-2xl bg-white text-neutral-900 hover:bg-white/90 md:h-14"
              >
                {config.cta.button}
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </div>
        </Card>
      </motion.div>
    </section>
  );
}
