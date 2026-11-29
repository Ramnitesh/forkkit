"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useMotionValue, useTransform } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import WhatsAppSupportButton, {
  WhatsAppIcon,
} from "@/components/landing/whatsapp-support-button";
import { supportWhatsappUrl } from "@/lib/contact";
import {
  ArrowRight,
  CalendarDays,
  Facebook,
  Instagram,
  Linkedin,
  MessageCircle,
  Rocket,
  Shield,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  Zap,
} from "lucide-react";
import { getTenantUrl } from "@/lib/navigation";
import { INDUSTRIES } from "@/lib/industries";
import { getDemoFallbacks } from "@/lib/demo-fallbacks";

function HeroPhone({ hero }) {
  return (
    <motion.div
      className="relative mx-auto hidden md:block"
      style={{
        transformPerspective: 1200,
        transformStyle: "preserve-3d",
      }}
      whileHover={{ rotateY: -4, rotateX: 3 }}
    >
      <div className="relative h-[580px] w-[290px]">
        <div className="absolute -inset-10 rounded-full bg-gradient-to-br from-primary/40 via-primary/30 to-primary/30 blur-3xl" />

        <div className="relative h-full w-full rounded-[48px] border-4 border-neutral-800 bg-gradient-to-b from-neutral-800 to-neutral-950 p-2 shadow-2xl">
          <div className="relative h-full w-full overflow-hidden rounded-[38px] bg-gradient-to-b from-neutral-50 to-white">
            <div
              className="relative h-36 w-full bg-cover"
              style={{
                backgroundImage: `url(${hero.banner})`,
                backgroundPosition: "center",
              }}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
              <div className="absolute bottom-2 left-3 text-white">
                <div className="text-xs font-bold">{hero.businessName}</div>
                <div className="text-[9px] opacity-80">
                  {hero.businessTagline}
                </div>
              </div>
            </div>

            <div className="space-y-2 p-3">
              <div className="flex gap-1.5 overflow-hidden">
                {hero.categories.map((category, index) => (
                  <span
                    key={index}
                    className={[
                      "whitespace-nowrap rounded-full px-2 py-0.5 text-[9px]",
                      index === 0
                        ? "bg-primary text-white"
                        : "bg-neutral-200 text-neutral-700",
                    ].join(" ")}
                  >
                    {category}
                  </span>
                ))}
              </div>

              {hero.products.map((product, index) => (
                <div
                  key={`${product.name}-${index}`}
                  className="overflow-hidden rounded-lg border border-neutral-200 shadow-sm"
                >
                  <div
                    className={`${index === 0 ? "h-20" : "h-16"} w-full bg-cover`}
                    style={{
                      backgroundImage: `url(${product.image})`,
                      backgroundPosition: "center",
                    }}
                  />
                  <div className="p-2">
                    <div className="text-[10px] font-bold text-neutral-900">
                      {product.name}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between">
                      <div className="text-[10px] font-bold text-primary">
                        {product.price}
                      </div>
                      <button
                        type="button"
                        className="rounded-full px-2 py-0.5 text-[8px] bg-primary text-primary-foreground hover:bg-primary/90"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="absolute bottom-3 left-3 right-3 flex justify-between rounded-full bg-primary px-3 py-2 text-[10px] font-bold text-white shadow-lg">
              <span>2 items</span>
              <span>Continue →</span>
            </div>
          </div>

          <div className="absolute left-1/2 top-3 h-5 w-24 -translate-x-1/2 rounded-full bg-neutral-950" />
        </div>

        {hero.floatingMessage && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0, y: [0, -8, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -right-24 top-32 hidden lg:block"
          >
            <div className="w-56 rounded-2xl rounded-tr-none bg-green-500 p-3 text-white shadow-2xl">
              <div className="flex items-center gap-1 text-[10px] opacity-90">
                <MessageCircle className="h-2.5 w-2.5" />
                {hero.floatingMessage.title}
              </div>
              <div className="mt-1 text-xs font-bold">
                {hero.floatingMessage.item}
              </div>
              <div className="mt-0.5 text-[10px] opacity-90">
                {hero.floatingMessage.detail}
              </div>
            </div>
          </motion.div>
        )}

        <motion.div
          animate={{ y: [0, -12, 0], rotate: [-2, 2, -2] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -left-12 top-16 hidden lg:block"
        >
          <div className="rounded-2xl bg-white p-3 text-neutral-900 shadow-2xl">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="M20 6 9 17l-5-5"/></svg></div>
              <div>
                <div className="text-[10px] text-neutral-500">Setup time</div>
                <div className="text-sm font-bold text-primary">60 seconds</div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export function Navbar({ config }) {
  return (
    <nav className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-neutral-950/70 backdrop-blur-md">
      <div className="container mx-auto flex items-center justify-between px-6 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-lg">
          <span className="inline-flex h-10 w-32 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
            <img
              src="/indocia.webp?v=2"
              alt="Indocia"
              className="h-12 w-28 rounded-xl object-cover"
            />
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/business/login"
            className="text-sm text-white/70 transition hover:text-white"
          >
            Sign in
          </Link>
          <Link href={config.primaryHref || "/signup"}>
            <Button
              size="sm"
              className="bg-primary text-primary-foreground hover:opacity-95"
            >
              Start free
            </Button>
          </Link>
        </div>
      </div>
    </nav>
  );
}

function Breadcrumbs({ items }) {
  if (!items?.length) return null;

  return (
    <nav aria-label="Breadcrumb" className="relative z-10 mb-8">
      <ol className="container mx-auto flex flex-wrap items-center gap-1.5 px-6 text-xs text-white/50">
        {items.map((item, index) => (
          <li key={item.href} className="flex items-center gap-1.5">
            {index > 0 && <span aria-hidden="true">/</span>}
            {item.href && index < items.length - 1 ? (
              <Link
                href={item.href}
                className="transition hover:text-white"
              >
                {item.name}
              </Link>
            ) : (
              <span aria-current="page" className="text-white/80">
                {item.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Hero({ config, heroRef, onMove }) {
  return (
    <section
      ref={heroRef}
      onMouseMove={onMove}
      className="relative overflow-hidden pb-24 pt-36"
    >
      <Breadcrumbs items={config.breadcrumbs} />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] animate-pulse rounded-full bg-primary/20 blur-3xl" />
        <div
          className="absolute -right-32 top-20 h-[500px] w-[500px] animate-pulse rounded-full bg-primary/30 blur-3xl"
          style={{ animationDelay: "1s" }}
        />
        <div
          className="absolute bottom-0 left-1/3 h-[400px] w-[400px] animate-pulse rounded-full bg-primary/20 blur-3xl"
          style={{ animationDelay: "2s" }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_60%,rgba(0,0,0,0.4))]" />
      </div>

      <div className="pointer-events-none absolute inset-0 select-none">
        {(
          config.floatingEmojis || [
            { e: "🧁", t: "8%", l: "6%", d: 0 },
            { e: "☕", t: "70%", l: "8%", d: 1.2 },
            { e: "🍽️", t: "22%", l: "92%", d: 0.7 },
            { e: "🛍️", t: "78%", l: "88%", d: 1.8 },
            { e: "💇", t: "55%", l: "4%", d: 2.5 },
          ]
        ).map((item, index) => (
          <motion.div
            key={index}
            className="pointer-events-none absolute text-4xl opacity-40 md:text-6xl"
            style={{ top: item.t, left: item.l }}
            animate={{ y: [0, -18, 0], rotate: [-4, 4, -4] }}
            transition={{
              duration: 5 + index,
              repeat: Infinity,
              delay: item.d,
              ease: "easeInOut",
            }}
          >
            {item.e}
          </motion.div>
        ))}
      </div>

      <div className="relative container mx-auto px-6">
        <div className="grid items-center gap-12 md:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {config.badge}
            </div>

            <h1 className="text-5xl font-black leading-[0.95] tracking-tight md:text-7xl">
              {config.title}
              <br />
              <span className="text-primary">{config.titleAccent}</span>
            </h1>

            <p className="mt-6 max-w-lg text-lg text-white/70">
              {config.description}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={config.primaryHref || "/signup"}>
                <Button
                  size="lg"
                  className="h-12 bg-primary text-primary-foreground px-6 shadow-lg shadow-primary/30 hover:opacity-95"
                >
                  {config.primaryCta}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>

              <a href={config.secondaryHref || "#demos"}>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 border-white/20 bg-white/5 text-white hover:bg-white/10"
                >
                  {config.secondaryCta}
                </Button>
              </a>
            </div>

            <p className="mt-4 text-xs text-white/50">
              No credit card · Free forever plan · Setup in 60s
            </p>
          </motion.div>

          <HeroPhone hero={config.hero} />
        </div>
      </div>
    </section>
  );
}

function Marquee({ items }) {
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

function Steps({ config }) {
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

function WhatsAppDemo({ config }) {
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

function Intro({ config }) {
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

function FAQ({ config }) {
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

function Related({ config }) {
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

function Demos({ config, tenants }) {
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

function CTA({ config }) {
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

export function Footer({ config, reserveSupportSpace = false }) {
  const CURATED = ["restaurant", "bakery", "salon", "boutique", "hotel"];
  const businesses = CURATED.map((slug) =>
    INDUSTRIES.find((industry) => industry.slug === slug)
  );

  return (
    <footer className="relative mt-8 overflow-hidden border-t border-white/10 bg-neutral-950">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -bottom-32 -left-32 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute right-0 top-10 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
      </div>

      <div className="relative container mx-auto px-6">
        <div className="grid grid-cols-3 gap-x-4 gap-y-8 py-10 lg:grid-cols-5 lg:gap-x-8 lg:py-12">
          <div className="col-span-3 lg:col-span-2">
            <Link href="/" className="inline-flex items-center">
              <span className="inline-flex h-8 w-24 items-center justify-center overflow-hidden rounded-lg bg-primary text-primary-foreground shadow-lg shadow-primary/20">
                <img
                  src="/indocia.webp?v=2"
                  alt="Indocia"
                  className="h-8 w-24 rounded-lg object-cover"
                />
              </span>
            </Link>

            <h3 className="mt-4 max-w-md text-xl font-black tracking-tight text-white">
              {config.footer.title}
              <br />
              <span className="text-primary">{config.footer.titleAccent}</span>
            </h3>

            <p className="mt-2 max-w-md text-xs leading-5 text-white/50">
              {config.footer.description}
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white/60">
                🇮🇳 Made for India
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white/60">
                💬 WhatsApp-first
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white/60">
                ⚡ 60-second setup
              </span>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-white/40">
                Follow Indocia
              </p>

              <div className="flex items-center gap-2">
                <a
                  href="https://instagram.com/indocia.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Indocia on Instagram"
                  className="group flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/60 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                >
                  <Instagram className="h-4 w-4 transition-transform group-hover:scale-110" />
                </a>

                <a
                  href="https://facebook.com/indocia"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Indocia on Facebook"
                  className="group flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/60 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                >
                  <Facebook className="h-4 w-4 transition-transform group-hover:scale-110" />
                </a>

                <a
                  href="https://linkedin.com/company/indocia"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Indocia on LinkedIn"
                  className="group flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/60 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                >
                  <Linkedin className="h-4 w-4 transition-transform group-hover:scale-110" />
                </a>

                <a
                  href={supportWhatsappUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Indocia on WhatsApp"
                  className="group flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/60 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                >
                  <WhatsAppIcon className="h-4 w-4 transition-transform group-hover:scale-110" />
                </a>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-white">Product</h4>
            <ul className="mt-3 space-y-1.5 text-xs">
              <li>
                <Link
                  href="/features"
                  className="text-white/50 transition hover:text-white"
                >
                  Features
                </Link>
              </li>
              <li>
                <Link
                  href="/pricing"
                  className="text-white/50 transition hover:text-white"
                >
                  Pricing
                </Link>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="text-white/50 transition hover:text-white"
                >
                  Blog
                </Link>
              </li>
              <li>
                <Link
                  href="#demos"
                  className="text-white/50 transition hover:text-white"
                >
                  Live demos
                </Link>
              </li>
              <li>
                <Link
                  href="/stores"
                  className="text-white/50 transition hover:text-white"
                >
                  All stores
                </Link>
              </li>
              <li>
                <Link
                  href="/products"
                  className="text-white/50 transition hover:text-white"
                >
                  Products
                </Link>
              </li>
              <li>
                <Link
                  href={config.primaryHref || "/signup"}
                  className="text-white/50 transition hover:text-white"
                >
                  Create storefront
                </Link>
              </li>
              <li>
                <Link
                  href="/business/login"
                  className="text-white/50 transition hover:text-white"
                >
                  Sign in
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-white">
              {config.footer.businessTitle}
            </h4>

            <ul className="mt-3 space-y-1.5 text-xs">
              {businesses.map((business) => (
                <li key={business.slug}>
                  <Link
                    href={`/${business.slug}`}
                    className="text-white/50 transition hover:text-white"
                  >
                    {business.icon} {business.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/industries"
                  className="font-medium text-primary/80 transition hover:text-primary"
                >
                  All industries →</Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-white">Company</h4>

            <ul className="mt-3 space-y-1.5 text-xs">
              <li>
                <Link
                  href="/legal/contact"
                  className="text-white/50 transition hover:text-white"
                >
                  Contact
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/privacy"
                  className="text-white/50 transition hover:text-white"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/terms"
                  className="text-white/50 transition hover:text-white"
                >
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/refund-policy"
                  className="text-white/50 transition hover:text-white"
                >
                  Refund Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/partner/register"
                  className="font-medium text-emerald-400/90 transition hover:text-emerald-400"
                >
                  Be A Partner
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div
          className={
            reserveSupportSpace
              ? "mt-8 border-t border-white/10 pt-5 pb-24"
              : "mt-8 border-t border-white/10 py-5"
          }
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
            <div>
              <p className="text-[11px] text-white/40">
                © {new Date().getFullYear()} Indocia. All rights reserved.
              </p>
              <p className="mt-0.5 text-[10px] text-white/25">
                Indocia is a product of Hexatech Innovation Private Limited.
              </p>
            </div>

            <div className="hidden text-[11px] text-white/30 sm:block">
              Built for local businesses across India 🇮🇳
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden text-[11px] text-white/30 sm:inline">
                WhatsApp-first commerce
              </span>
              <span className="hidden h-1 w-1 rounded-full bg-white/20 sm:block" />
              <Link
                href={config.primaryHref || "/signup"}
                className="text-[11px] font-medium text-white/60 transition hover:text-white"
              >
                Get started →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function IndustryLandingPage({ config, beforeFooter }) {
  const [tenants, setTenants] = useState([]);
  const heroRef = useRef(null);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotX = useTransform(my, [-0.5, 0.5], [8, -8]);
  const rotY = useTransform(mx, [-0.5, 0.5], [-12, 12]);

  useEffect(() => {
    const query =
      config.slug && config.slug !== "general"
        ? `?industry=${encodeURIComponent(config.slug)}`
        : "";

    fetch(`/api/public/demo-tenants${query}`)
      .then(async (r) => {
        const text = await r.text();

        try {
          const d = JSON.parse(text);
          setTenants(d.tenants || []);
        } catch (e) {
          console.error("TENANTS JSON ERROR:", e);
        }
      })
      .catch((err) => {
        console.error("TENANTS FETCH ERROR:", err);
      });
  }, [config.slug]);

  const onMove = (event) => {
    const rect = heroRef.current?.getBoundingClientRect();
    if (!rect) return;

    mx.set((event.clientX - rect.left) / rect.width - 0.5);
    my.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-neutral-950 text-white">
      <Navbar config={config} />
      <Hero config={config} heroRef={heroRef} onMove={onMove} />
      <Marquee items={config.marquee} />
      <Steps config={config} />
      <WhatsAppDemo config={config} />
      <Intro config={config} />
      <FAQ config={config} />
      <Demos config={config} tenants={tenants} />
      <Related config={config} />
      <CTA config={config} />
      {beforeFooter}
      <Footer config={config} reserveSupportSpace />

      <WhatsAppSupportButton />

      <style jsx global>{`
        @keyframes marquee {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-33.333%);
          }
        }

        .animate-marquee {
          animation: marquee 30s linear infinite;
        }
      `}</style>
    </div>
  );
}
