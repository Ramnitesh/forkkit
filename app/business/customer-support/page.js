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
      <section className="relative overflow-hidden rounded-3xl bg-primary px-6 py-8 text-primary-foreground shadow-none sm:px-9 sm:py-10">
        <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full" />
        <div className="absolute -bottom-28 left-1/3 h-56 w-56 rounded-full" />
        <div className="relative max-w-2xl">
          <div className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/5 ring-1 ring-primary/20">
            <Headset className="h-5 w-5 text-primary-foreground" />
          </div>
          <p className="text-sm font-semibold text-primary-foreground">Help &amp; Support</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">We&apos;re here to help your business run smoothly.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-primary-foreground sm:text-base">
            Get quick help with your Indocia dashboard, storefront, orders, and account. Share a few details with our team and we&apos;ll take it from there.
          </p>
          <Button asChild variant="tertiary" className="mt-6 h-11 rounded-xl bg-whatsapp px-5 text-sm font-semibold text-whatsapp-foreground hover:bg-whatsapp/90">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon className="mr-2 h-5 w-5" />
              Chat on WhatsApp
              <ArrowUpRight className="ml-2 h-4 w-4" />
            </a>
          </Button>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="border-border p-6 shadow-sm sm:p-7">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-surface text-success-foreground"><MessageCircle className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-bold text-foreground">How to get support</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">Including these details helps us understand and resolve your request faster.</p>
            </div>
          </div>
          <ol className="mt-6 space-y-4">
            {CONTACT_STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-3 text-sm text-foreground">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-foreground">{index + 1}</span>
                <span className="pt-0.5 leading-5">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-6 rounded-xl border border-warning/20 bg-warning-surface p-4 text-sm leading-5 text-warning-foreground">
            <span className="font-semibold">Please note:</span> Never share your password, OTP, card details, or UPI PIN with anyone - including support.
          </div>
        </Card>

        <Card className="border-border p-6 shadow-sm sm:p-7">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground"><BookOpen className="h-5 w-5" /></div>
          <h2 className="mt-4 text-lg font-bold text-foreground">Before you contact us</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">A few quick checks can solve common issues right away.</p>
          <ul className="mt-5 space-y-3">
            {[
              "Refresh the page and sign in again.",
              "Check that your internet connection is stable.",
              "For an order issue, keep the order number handy.",
              "For a storefront issue, copy the page link you are viewing.",
            ].map((item) => (
              <li key={item} className="flex gap-3 text-sm leading-5 text-foreground"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />{item}</li>
            ))}
          </ul>
        </Card>
      </section>

      <section>
        <div className="mb-4 flex items-center gap-2"><CircleHelp className="h-5 w-5 text-muted-foreground" /><h2 className="text-lg font-bold text-foreground">What can we help with?</h2></div>
        <div className="grid gap-4 md:grid-cols-3">
          {HELP_TOPICS.map(({ icon: Icon, title, description }) => (
            <Card key={title} className="border-border p-5 shadow-none transition-shadow hover:shadow-none">
              <Icon className="h-5 w-5 text-foreground" />
              <h3 className="mt-4 font-semibold text-foreground">{title}</h3>
              <p className="mt-1.5 text-sm leading-5 text-muted-foreground">{description}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-none sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-success-foreground">Quick help</p>
            <h2 className="mt-1 text-lg font-bold text-foreground">Find what you need before starting a chat</h2>
          </div>
          <p className="text-sm text-muted-foreground">A little context helps support resolve issues faster.</p>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {quickLinks.map(({ href, label, description }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-xl border border-border p-4 transition-all hover:-translate-y-0.5 hover:border-primary/20 hover:bg-primary/5 hover:shadow-none"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-foreground">{label}</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
              <p className="mt-1.5 text-sm leading-5 text-muted-foreground">{description}</p>
            </Link>
          ))}
        </div>
      </section>

      <Card className="flex flex-col items-start justify-between gap-4 border-success/20 bg-success-surface p-5 sm:flex-row sm:items-center sm:p-6">
        <div><h2 className="font-bold text-foreground">Still need a hand?</h2><p className="mt-1 text-sm text-muted-foreground">Our WhatsApp support team is ready to help with your question.</p></div>
        <Button asChild variant="tertiary" className="shrink-0 bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90">
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"><WhatsAppIcon className="mr-2 h-4 w-4" />Start WhatsApp chat</a>
        </Button>
      </Card>
    </div>
  );
}
