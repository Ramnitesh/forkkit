import Link from "next/link";
import { ArrowLeft, Mail, MessageCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

import { pageMetadata } from "@/lib/seo";
import { SUPPORT_EMAIL, supportEmailUrl, supportWhatsappUrl } from "@/lib/contact";

export const metadata = pageMetadata({
  title: "Contact Indocia",
  description: "Get in touch with the Indocia team - support, sales and partnership enquiries for your business website and WhatsApp ordering.",
  path: "/legal/contact",
});

export default function ContactPage() {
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

      {/* Contact Cards */}
      <section className="container mx-auto max-w-4xl px-6 pb-16">
        <div className="grid gap-5 md:grid-cols-2">
          {/* Email */}
          <a
            href={supportEmailUrl("Indocia support request")}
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
              {SUPPORT_EMAIL}
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </div>
          </a>

          {/* WhatsApp */}
          <a
            href={supportWhatsappUrl("Hi Indocia, I need help.")}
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

        {/* Business Enquiry */}
        <div className="mt-6 rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-8 text-center md:p-12">
          <h2 className="text-2xl font-bold md:text-3xl">
            Building something for your business?
          </h2>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-white/55">
            Whether you're running a bakery, café, tiffin service, florist,
            restaurant, cloud kitchen or another local business, we'd love to
            hear how Indocia can help.
          </p>

          <a href={supportEmailUrl("Indocia business enquiry")}>
            <Button
              size="lg"
              className="mt-7 bg-gradient-to-r from-orange-500 to-rose-500"
            >
              Send us an email
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </a>
        </div>

        {/* Company Information */}
        <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">
              About the company
            </p>

            <h2 className="mt-3 text-2xl font-bold">
              Hexatech Innovation Private Limited
            </h2>

            <p className="mt-3 text-sm leading-6 text-white/50">
              Indocia is a product of Hexatech Innovation Private Limited,
              focused on helping local businesses build and manage their online
              presence with simple digital tools.
            </p>
          </div>

          {/* Temporary / Dummy Company Details */}
          <div className="mx-auto mt-8 grid max-w-3xl gap-4 text-sm sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-white/40">
                Registered Company
              </p>

              <p className="mt-1 font-medium text-white/80">
                Hexatech Innovation Private Limited
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-white/40">
                Registered Office
              </p>

              <p className="mt-1 font-medium text-white/80">
                Plot No. 45, Khasara No. 152, Dhanesh Nagar, Jodhpur - 342001,
                Rajasthan, India
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-white/40">
                Company Website
              </p>

              <a
                href="https://www.hexatech.dev"
                className="mt-1 block font-medium text-orange-400 transition hover:text-orange-300"
              >
                www.hexatech.dev
              </a>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-white/40">
                Company Email
              </p>

              <a
                href={supportEmailUrl("Indocia support request")}
                className="mt-1 block font-medium text-orange-400 transition hover:text-orange-300"
              >
                {SUPPORT_EMAIL}
              </a>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-white/40">
                CIN
              </p>

              <a className="mt-1 block font-medium text-orange-400 transition hover:text-orange-300">
                U62099RJ2023PTC087239
              </a>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-white/30">
            Company information shown here is currently provisional and will be
            updated with the official registered details.
          </p>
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
