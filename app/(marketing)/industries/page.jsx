import Link from "next/link";
import { Footer, Navbar } from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { INDUSTRIES } from "@/lib/industries";
import {
  pageMetadata,
  breadcrumbJsonLd,
} from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Industries We Serve — Websites for 20+ Business Types | Indocia",
  description:
    "Bakeries, cafés, restaurants, salons, spas, hotels, boutiques, local shops, tiffin services, florists, gyms and more — websites with WhatsApp ordering for every local business.",
  path: "/industries",
});

const GROUPS = [
  { key: "food", label: "Food & Beverage" },
  { key: "retail", label: "Retail & Lifestyle" },
  { key: "beauty", label: "Beauty & Personal Care" },
  { key: "health", label: "Health, Fitness & Pet Care" },
  { key: "spaces", label: "Spaces & Accommodation" },
  { key: "everyday", label: "Everyday & Home Services" },
];

export default function IndustriesPage() {
  const config = getIndustryLanding("home");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Industries", path: "/industries" },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "Indocia industries",
        itemListElement: INDUSTRIES.map((industry, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: industry.label,
          url: `https://indocia.in/${industry.slug}`,
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <JsonLd data={jsonLd} />
      <Navbar config={config} />

      <header className="relative overflow-hidden pb-10 pt-36">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-orange-500/25 blur-3xl" />
          <div className="absolute -right-32 top-10 h-[420px] w-[420px] rounded-full bg-fuchsia-500/20 blur-3xl" />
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
            <span className="text-white/70">Industries</span>
          </nav>

          <div className="max-w-3xl">
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-orange-400">
              {INDUSTRIES.length}+ business types
            </p>
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
              Websites for every kind of{" "}
              <span className="bg-gradient-to-r from-orange-400 to-fuchsia-400 bg-clip-text text-transparent">
                local business.
              </span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/65">
              Indocia is built around how each industry actually sells —
              ordering for bakeries and restaurants, bookings for salons and
              hotels, catalogues for boutiques and shops. Pick yours and see
              the setup.
            </p>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 pb-16">
        {GROUPS.map((group) => {
          const items = INDUSTRIES.filter(
            (industry) => industry.group === group.key
          );

          if (!items.length) return null;

          return (
            <section key={group.key} className="border-t border-white/10 py-10">
              <h2 className="text-xl font-black tracking-tight text-white md:text-2xl">
                {group.label}
              </h2>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((industry) => (
                  <Link
                    key={industry.slug}
                    href={`/${industry.slug}`}
                    className="group rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-orange-400/40 hover:bg-white/[0.07]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{industry.icon}</span>
                      <span className="text-lg font-bold text-white group-hover:text-orange-300">
                        {industry.label}
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-3 text-sm leading-6 text-white/55">
                      {industry.seoDescription}
                    </p>
                    <span className="mt-4 inline-block text-xs font-semibold text-orange-400/80 group-hover:text-orange-400">
                      View page →
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        <section className="border-t border-white/10 py-12 text-center">
          <h2 className="text-3xl font-black md:text-4xl">
            Not sure where you fit?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-white/60">
            If you sell a product or a service to local customers, Indocia
            works for you. Start free and pick your industry during signup.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/signup"
              className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-7 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Start free
            </Link>
            <Link
              href="/blog"
              className="rounded-full border border-white/15 bg-white/5 px-7 py-3 text-sm font-semibold text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              Read the guides
            </Link>
          </div>
        </section>
      </main>

      <Footer config={config} />
    </div>
  );
}
