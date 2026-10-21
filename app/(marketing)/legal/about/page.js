import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Store,
  MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";

import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "About Indocia - Websites & WhatsApp Ordering for Local Businesses",
  description: "Indocia helps local businesses in India launch websites and take orders and bookings through WhatsApp. Learn about the team and mission behind Indocia.",
  path: "/legal/about",
});

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      {/* Header */}
      <header className="border-b border-white/10">
        <div className="container mx-auto flex items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center">
            <span className="inline-flex h-10 w-32 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 shadow-lg">
              <img
                src="/indocia.webp"
                alt="Indocia"
                className="h-12 w-28 rounded-xl object-cover"
              />
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back home
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden py-24">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-orange-500/20 blur-3xl" />
        <div className="absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-fuchsia-500/20 blur-3xl" />

        <div className="container relative mx-auto max-w-4xl px-6 text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/70">
            <Sparkles className="h-4 w-4 text-orange-400" />
            Built for local businesses
          </div>

          <h1 className="text-5xl font-black tracking-tight md:text-7xl">
            We help local businesses
            <br />
            <span className="bg-gradient-to-r from-orange-400 via-rose-400 to-fuchsia-400 bg-clip-text text-transparent">
              get online faster.
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-white/65">
            Indocia makes it simple for local businesses to create a beautiful
            online storefront, showcase their products and receive orders
            directly through WhatsApp.
          </p>
        </div>
      </section>

      {/* Story */}
      <section className="container mx-auto max-w-5xl px-6 py-16">
        <div className="grid gap-8 md:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/10">
              <Store className="h-6 w-6 text-orange-400" />
            </div>

            <h2 className="text-2xl font-bold">Our mission</h2>

            <p className="mt-4 leading-7 text-white/60">
              Many local businesses have great products but don't have the time,
              technical knowledge or budget to build an online ordering system.
            </p>

            <p className="mt-4 leading-7 text-white/60">
              Indocia is designed to remove that complexity. A business can
              create its storefront, add products, share its link and start
              accepting orders without having to build everything from scratch.
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-green-500/10">
              <MessageCircle className="h-6 w-6 text-green-400" />
            </div>

            <h2 className="text-2xl font-bold">WhatsApp-first</h2>

            <p className="mt-4 leading-7 text-white/60">
              We believe businesses shouldn't have to completely change the way
              they communicate with their customers.
            </p>

            <p className="mt-4 leading-7 text-white/60">
              That's why Indocia focuses on a simple experience where customers
              browse online and businesses can continue handling their
              conversations and orders through WhatsApp.
            </p>
          </div>
        </div>
      </section>

      {/* What we believe */}
      <section className="border-y border-white/10 bg-white/[0.02]">
        <div className="container mx-auto max-w-5xl px-6 py-20">
          <h2 className="text-center text-3xl font-black md:text-4xl">
            What we believe
          </h2>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              {
                title: "Simple",
                text: "Technology should make running a business easier, not harder.",
              },
              {
                title: "Beautiful",
                text: "Every local business deserves a storefront they can be proud of.",
              },
              {
                title: "Accessible",
                text: "Getting online shouldn't require a technical team or a huge budget.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
              >
                <h3 className="text-xl font-bold">{item.title}</h3>
                <p className="mt-3 text-sm leading-6 text-white/60">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto max-w-5xl px-6 py-20">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 p-10 text-center md:p-14">
          <div className="relative">
            <h2 className="text-3xl font-black md:text-5xl">
              Your shop. Online in 60 seconds.
            </h2>

            <p className="mx-auto mt-4 max-w-xl text-white/90">
              Create your Indocia storefront and start sharing it with your
              customers.
            </p>

            <Link href="/signup">
              <Button
                size="lg"
                className="mt-8 bg-white text-neutral-900 shadow-xl hover:bg-white/90"
              >
                Start free
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10">
        <div className="container mx-auto px-6 py-8 text-center">
          <p className="text-sm font-medium text-white/70">
            © {new Date().getFullYear()} Indocia. All rights reserved.
          </p>

          <p className="mt-1 text-xs text-white/35">
            Indocia is a product of Hexatech Innovation Private Limited.
          </p>
        </div>
      </footer>
    </div>
  );
}
