"use client";

/* Top bar and footer, shared by the landing, blog and industry pages. */

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/landing/whatsapp-support-button";
import { supportWhatsappUrl } from "@/lib/core/contact";
import { Facebook, Instagram, Linkedin } from "@/components/common/brand-icons";
import { INDUSTRIES } from "@/lib/business/industries";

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
