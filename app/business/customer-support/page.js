"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  FileText,
  Headset,
  MessageCircle,
  ShieldCheck,
  Store,
} from "lucide-react";

import { canAccessBusinessRoute } from "@/lib/business-route-access";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { WhatsAppIcon } from "@/components/landing/whatsapp-support-button";
import { supportWhatsappUrl } from "@/lib/contact";

const CONTACT_STEPS = [
  "Open WhatsApp using the button below.",
  "Tell us your store name and the mobile number registered with Indocia.",
  "Briefly describe what you were doing and what you expected to happen.",
  "Attach a screenshot or screen recording if you see an error.",
];

const HELP_TOPICS = [
  {
    icon: Store,
    title: "Storefront & catalogue",
    description: "Help with products, services, categories, pricing, and your public store link.",
  },
  {
    icon: FileText,
    title: "Orders & payments",
    description: "Get assistance with orders, bookings, invoices, payment options, or refunds.",
  },
  {
    icon: ShieldCheck,
    title: "Account & access",
    description: "Contact us for login, staff permissions, plan, or account-security questions.",
  },
];

const QUICK_LINKS = [
  {
    href: "/business/orders",
    label: "Check orders",
    description: "Find the order number before you chat with us.",
  },
  {
    href: "/business/settings",
    label: "Open settings",
    description: "Review business, staff, and storefront details.",
  },
  {
    href: "/business/features",
    label: "Manage features",
    description: "View your plan and enabled business tools.",
  },
];

export default function CustomerSupportPage() {
  const [accessUser, setAccessUser] = useState(null);

  /* Hide any quick link the signed-in role is not allowed to open. */
  useEffect(() => {
    try {
      setAccessUser(
        JSON.parse(localStorage.getItem("indocia-user") || "null"),
      );
    } catch {
      setAccessUser(null);
    }
  }, []);

  const whatsappUrl = supportWhatsappUrl(
    "Hi Indocia, I need help with my business dashboard.",
  );

  const quickLinks = QUICK_LINKS.filter((link) =>
    canAccessBusinessRoute(link.href, accessUser),
  );

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 pb-8">
      <section className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-8 text-white shadow-xl sm:px-9 sm:py-10">
        <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#25D366]/20 blur-3xl" />
        <div className="absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <div className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
            <Headset className="h-5 w-5 text-[#9bf0bb]" />
          </div>
          <p className="text-sm font-semibold text-[#9bf0bb]">Help &amp; Support</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">We&apos;re here to help your business run smoothly.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
            Get quick help with your Indocia dashboard, storefront, orders, and account. Share a few details with our team and we&apos;ll take it from there.
          </p>
          <Button asChild className="mt-6 h-11 rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-white hover:bg-[#20bd5a]">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon className="mr-2 h-5 w-5" />
              Chat on WhatsApp
              <ArrowUpRight className="ml-2 h-4 w-4" />
            </a>
          </Button>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="border-slate-200 p-6 shadow-sm sm:p-7">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e9fbef] text-[#128C3E]"><MessageCircle className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">How to get support</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">Including these details helps us understand and resolve your request faster.</p>
            </div>
          </div>
          <ol className="mt-6 space-y-4">
            {CONTACT_STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-3 text-sm text-slate-700">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">{index + 1}</span>
                <span className="pt-0.5 leading-5">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-900">
            <span className="font-semibold">Please note:</span> Never share your password, OTP, card details, or UPI PIN with anyone - including support.
          </div>
        </Card>

        <Card className="border-slate-200 p-6 shadow-sm sm:p-7">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><BookOpen className="h-5 w-5" /></div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">Before you contact us</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">A few quick checks can solve common issues right away.</p>
          <ul className="mt-5 space-y-3">
            {[
              "Refresh the page and sign in again.",
              "Check that your internet connection is stable.",
              "For an order issue, keep the order number handy.",
              "For a storefront issue, copy the page link you are viewing.",
            ].map((item) => (
              <li key={item} className="flex gap-3 text-sm leading-5 text-slate-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#25D366]" />{item}</li>
            ))}
          </ul>
        </Card>
      </section>

      <section>
        <div className="mb-4 flex items-center gap-2"><CircleHelp className="h-5 w-5 text-slate-500" /><h2 className="text-lg font-bold text-slate-900">What can we help with?</h2></div>
        <div className="grid gap-4 md:grid-cols-3">
          {HELP_TOPICS.map(({ icon: Icon, title, description }) => (
            <Card key={title} className="border-slate-200 p-5 shadow-sm transition-shadow hover:shadow-md">
              <Icon className="h-5 w-5 text-slate-700" />
              <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm leading-5 text-slate-500">{description}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-[#128C3E]">Quick help</p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">Find what you need before starting a chat</h2>
          </div>
          <p className="text-sm text-slate-500">A little context helps support resolve issues faster.</p>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {quickLinks.map(({ href, label, description }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-xl border border-slate-200 p-4 transition-all hover:-translate-y-0.5 hover:border-[#a9e8bf] hover:bg-[#f2fcf5] hover:shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-slate-900">{label}</span>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#128C3E]" />
              </div>
              <p className="mt-1.5 text-sm leading-5 text-slate-500">{description}</p>
            </Link>
          ))}
        </div>
      </section>

      <Card className="flex flex-col items-start justify-between gap-4 border-[#c9f1d6] bg-[#f2fcf5] p-5 sm:flex-row sm:items-center sm:p-6">
        <div><h2 className="font-bold text-slate-900">Still need a hand?</h2><p className="mt-1 text-sm text-slate-600">Our WhatsApp support team is ready to help with your question.</p></div>
        <Button asChild className="shrink-0 bg-[#25D366] text-white hover:bg-[#20bd5a]">
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"><WhatsAppIcon className="mr-2 h-4 w-4" />Start WhatsApp chat</a>
        </Button>
      </Card>
    </div>
  );
}
