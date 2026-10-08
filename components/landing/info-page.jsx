import Link from "next/link";
import { Footer, Navbar } from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import {
  breadcrumbJsonLd,
  faqJsonLd,
} from "@/lib/seo";

/*
 * Server-rendered template for product / use-case pages
 * (/whatsapp-ordering, /pricing, /features, ...).
 */
export default function InfoPage({ page }) {
  const config = getIndustryLanding("home");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: page.h1, path: `/${page.slug}` },
      ]),
      faqJsonLd(page.faq),
    ],
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <JsonLd data={jsonLd} />
      <Navbar config={config} />

      <header className="relative overflow-hidden pb-14 pt-36">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-orange-500/25 blur-3xl" />
          <div
            className="absolute -right-32 top-10 h-[420px] w-[420px] rounded-full bg-fuchsia-500/20 blur-3xl"
            style={{ animationDelay: "1s" }}
          />
        </div>

        <div className="relative container mx-auto px-6">
          <nav
            aria-label="Breadcrumb"
            className="mb-8 flex items-center gap-2 text-xs text-white/40"
          >
            <Link href="/" className="transition hover:text-white">
              Home
            </Link>
            <span>/</span>
            <span className="text-white/70">{page.h1}</span>
          </nav>

          <div className="max-w-3xl">
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
              {page.h1}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/65">
              {page.lead}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_40px_-10px_rgba(251,113,133,0.6)] transition hover:opacity-90"
              >
                {page.cta.button}
              </Link>
              <Link
                href="/pricing"
                className="rounded-full border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                See pricing
              </Link>
            </div>

            <p className="mt-4 text-xs text-white/40">
              {page.cta.description}
            </p>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-3xl px-6 pb-8">
        {page.sections.map((section) => (
          <section key={section.h2} className="border-t border-white/10 py-10">
            <h2 className="text-2xl font-black tracking-tight md:text-3xl">
              {section.h2}
            </h2>

            {section.body?.map((paragraph, index) => (
              <p key={index} className="mt-4 leading-7 text-white/65">
                {paragraph}
              </p>
            ))}

            {section.list && (
              <ul className="mt-5 space-y-3 text-white/70">
                {section.list.map((item) => (
                  <li key={item} className="flex gap-3">
                    <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
                    <span className="leading-7">{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <section className="border-t border-white/10 py-10">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">
            Frequently asked questions
          </h2>

          <div className="mt-6 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/5">
            {page.faq.map((item) => (
              <details key={item.q} className="group p-5">
                <summary className="cursor-pointer list-none text-sm font-semibold text-white md:text-base [&::-webkit-details-marker]:hidden">
                  <span className="flex items-start justify-between gap-4">
                    {item.q}
                    <span className="mt-0.5 shrink-0 text-orange-400 transition group-open:rotate-45">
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
        </section>
      </main>

      <section className="container mx-auto max-w-3xl px-6 py-10">
        <div className="rounded-3xl border-0 bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 p-10 text-center">
          <h2 className="text-3xl font-black md:text-4xl">
            {page.cta.title}
          </h2>
          <p className="mt-3 text-base opacity-90">{page.cta.description}</p>
          <Link
            href="/signup"
            className="mt-6 inline-block rounded-full bg-white px-8 py-3.5 text-sm font-bold text-neutral-900 shadow-2xl transition hover:bg-white/90"
          >
            {page.cta.button} →
          </Link>
        </div>
      </section>

      <div className="pb-16">
        <Footer config={config} />
      </div>
    </div>
  );
}
