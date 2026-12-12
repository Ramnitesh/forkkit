"use client";

/* The top of an industry landing page: breadcrumbs, headline and phone preview. */

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ArrowRight, MessageCircle, Sparkles } from "lucide-react";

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

export function Hero({ config, heroRef, onMove }) {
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
