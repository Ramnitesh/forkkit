"use client";

import Link from "next/link";
import { ArrowLeft, Mail, MessageCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      {/* Header */}
      <header className="border-b border-white/10">
        <div className="container mx-auto flex items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center">
            <span className="inline-flex h-10 w-32 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 shadow-lg">
              <img
                src="/indocia.png"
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
        <div className="absolute -left-40 top-0 h-[450px] w-[450px] rounded-full bg-orange-500/20 blur-3xl" />
        <div className="absolute -right-40 top-20 h-[450px] w-[450px] rounded-full bg-fuchsia-500/20 blur-3xl" />

        <div className="container relative mx-auto max-w-4xl px-6 text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/70">
            <MessageCircle className="h-4 w-4 text-green-400" />
            We'd love to hear from you
          </div>

          <h1 className="text-5xl font-black md:text-7xl">
            Let's
            <span className="bg-gradient-to-r from-orange-400 via-rose-400 to-fuchsia-400 bg-clip-text text-transparent">
              {" "}
              talk.
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-lg text-white/60">
            Have a question about Indocia, need help with your storefront, or
            want to share feedback? Get in touch with us.
          </p>
        </div>
      </section>

      {/* Contact cards */}
      <section className="container mx-auto max-w-4xl px-6 pb-24">
        <div className="grid gap-5 md:grid-cols-2">
          {/* Email */}
          <a
            href="mailto:support@indocia.in"
            className="group rounded-3xl border border-white/10 bg-white/[0.04] p-8 transition hover:-translate-y-1 hover:border-white/20 hover:bg-white/[0.07]"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/10">
              <Mail className="h-7 w-7 text-orange-400" />
            </div>

            <h2 className="mt-6 text-2xl font-bold">Email us</h2>

            <p className="mt-2 text-sm leading-6 text-white/50">
              For support, questions, feedback and business enquiries.
            </p>

            <div className="mt-5 flex items-center gap-2 font-semibold text-orange-400">
              support@indocia.in
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </div>
          </a>

          {/* WhatsApp */}
          <a
            href="https://wa.me/"
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-3xl border border-white/10 bg-white/[0.04] p-8 transition hover:-translate-y-1 hover:border-white/20 hover:bg-white/[0.07]"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-500/10">
              <MessageCircle className="h-7 w-7 text-green-400" />
            </div>

            <h2 className="mt-6 text-2xl font-bold">WhatsApp</h2>

            <p className="mt-2 text-sm leading-6 text-white/50">
              Reach out to us directly for quick questions and assistance.
            </p>

            <div className="mt-5 flex items-center gap-2 font-semibold text-green-400">
              Chat with us
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </div>
          </a>
        </div>

        {/* Business enquiry */}
        <div className="mt-6 rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-8 text-center md:p-12">
          <h2 className="text-2xl font-bold md:text-3xl">
            Building something for your business?
          </h2>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-white/55">
            Whether you're running a bakery, café, tiffin service, florist,
            restaurant, cloud kitchen or another local business, we'd love to
            hear how Indocia can help.
          </p>

          <a href="mailto:support@indocia.in">
            <Button
              size="lg"
              className="mt-7 bg-gradient-to-r from-orange-500 to-rose-500"
            >
              Send us an email
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8 text-center text-xs text-white/40">
        © {new Date().getFullYear()} Indocia. All rights reserved.
      </footer>
    </div>
  );
}
