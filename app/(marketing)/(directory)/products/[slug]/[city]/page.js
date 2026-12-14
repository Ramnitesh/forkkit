import Link from "next/link";
import { notFound } from "next/navigation";

import JsonLd from "@/components/seo/json-ld";
import { getCity } from "@/lib/marketing/cities";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  faqJsonLd,
  pageMetadata,
} from "@/lib/marketing/seo";
import {
  firstImage,
  formatPrice,
  humanizeRef,
  loadProductMatches,
  storeProductUrl,
} from "@/lib/marketing/seo-directory";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug, city: citySlug } = await params;
  const city = getCity(citySlug);

  if (!city) {
    return pageMetadata({
      title: "City not found | Indocia",
      description: "This Indocia city page is not available.",
      path: `/products/${slug}/${citySlug}`,
      robots: { index: false, follow: true },
    });
  }

  const matches = await loadProductMatches(slug);
  const canonicalSlug = matches[0]?.slug || slug;
  const name = matches[0]?.name || humanizeRef(slug);

  return pageMetadata({
    title: `${name} in ${city.name} - Buy online | Indocia`,
    description: `Looking for ${name} in ${city.name}? Find it on Indocia storefronts, compare prices and order directly on WhatsApp.`,
    path: `/products/${canonicalSlug}/${city.slug}`,
    keywords: [
      `${name} ${city.name}`,
      `buy ${name} in ${city.name}`,
      `${name} ${city.name} online`,
      `${name} near me`,
      name,
      `${city.name} online shopping`,
      "Indocia",
    ].filter(Boolean),
  });
}

export default async function ProductCityPage({ params }) {
  const { slug, city: citySlug } = await params;
  const city = getCity(citySlug);

  if (!city) notFound();

  const matches = await loadProductMatches(slug);

  if (!matches.length) notFound();

  const canonicalSlug = matches[0].slug || slug;
  const name = matches[0].name || humanizeRef(slug);
  const url = absoluteUrl(`/products/${canonicalSlug}/${city.slug}`);
  const image = firstImage(matches[0].images);
  const storeNames = [...new Set(matches.map((item) => item.tenantName))];
  const prices = matches
    .map((item) => Number(item.discountPrice || item.price))
    .filter((value) => Number.isFinite(value) && value > 0);

  const faqs = [
    {
      q: `Where can I buy ${name} in ${city.name}?`,
      a: `You can order ${name} online from Indocia storefronts. Browse the stores below, check the price and send your order on WhatsApp.`,
    },
    {
      q: `Is ${name} available near me in ${city.name}?`,
      a: `${name} is listed by ${storeNames.join(", ")} on Indocia. Open a product page to confirm current availability and delivery options.`,
    },
    {
      q: `How do I order ${name} in ${city.name} using Indocia?`,
      a: `Choose a store, open the ${name} page and place the order directly on WhatsApp. No app download is required.`,
    },
  ];

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Products", path: "/products" },
        { name, path: `/products/${canonicalSlug}` },
        { name: city.name, path: `/products/${canonicalSlug}/${city.slug}` },
      ]),
      {
        "@type": "Product",
        "@id": `${url}#product`,
        name,
        description: `${name} available to order online in ${city.name} from Indocia stores.`,
        ...(image ? { image } : {}),
        url,
        offers:
          prices.length > 0
            ? {
                "@type": "AggregateOffer",
                priceCurrency: "INR",
                lowPrice: Math.min(...prices),
                highPrice: Math.max(...prices),
                offerCount: prices.length,
                availability: "https://schema.org/InStock",
              }
            : undefined,
      },
      {
        "@type": "Service",
        name: `${name} ordering in ${city.name}`,
        serviceType: `${name} online ordering`,
        areaServed: { "@type": "City", name: city.name },
        provider: {
          "@type": "Organization",
          name: "Indocia",
          url: "https://indocia.in",
        },
        url,
      },
      {
        "@type": "ItemList",
        numberOfItems: matches.length,
        itemListElement: matches.map((match, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: `${name} from ${match.tenantName}`,
          url: storeProductUrl(match, match.tenantSlug),
        })),
      },
      faqJsonLd(faqs),
    ],
  };

  return (
    <>
      <JsonLd data={structuredData} />

      <main className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <nav className="text-sm text-slate-500">
          <Link href="/" className="hover:text-indigo-600">
            Home
          </Link>
          <span className="mx-2">/</span>
          <Link href="/products" className="hover:text-indigo-600">
            Products
          </Link>
          <span className="mx-2">/</span>
          <Link
            href={`/products/${encodeURIComponent(slug)}`}
            className="hover:text-indigo-600"
          >
            {name}
          </Link>
          <span className="mx-2">/</span>
          <span className="text-slate-700">{city.name}</span>
        </nav>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">
            {city.name}, {city.region}
          </p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
            {name} in {city.name} - order online from Indocia stores
          </h1>
          <p className="mt-4 max-w-3xl text-base text-slate-600">
            Looking for {name} in {city.name}? Indocia makes it easy to find the
            exact product across live storefronts, compare prices and order on
            WhatsApp. Popular areas include {city.areas.join(", ")}.
          </p>
          {prices.length > 0 && (
            <p className="mt-4 text-lg font-semibold text-indigo-600">
              From {formatPrice(Math.min(...prices))}
            </p>
          )}
        </div>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Stores selling {name} for {city.name} customers
          </h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((match) => (
              <article
                key={`${match.tenantSlug}-${match.id}`}
                className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  {match.tenantName}
                </p>
                <h3 className="mt-2 text-lg font-semibold">{match.name}</h3>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {formatPrice(match.discountPrice || match.price) || "View price"}
                </p>
                <div className="mt-auto flex flex-wrap gap-4 pt-6 text-sm font-semibold text-indigo-600">
                  <Link
                    href={`/stores/${match.tenantSlug}/products/${encodeURIComponent(match.slug || match.id)}`}
                  >
                    {match.name} at {match.tenantName} →
                  </Link>
                  <a
                    href={storeProductUrl(match, match.tenantSlug)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open storefront
                  </a>
                  <Link href={`/stores/${match.tenantSlug}`}>
                    About store
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 rounded-2xl bg-slate-50 p-8">
          <h2 className="text-2xl font-bold tracking-tight">
            Shop in {city.name} on Indocia
          </h2>
          <p className="mt-3 text-slate-600">
            Indocia gives local businesses in {city.name} their own website and
            product pages. Search by product name, store name or city to find
            exactly what you need and order without installing an app.
          </p>
          <Link
            href={`/local-shop/${city.slug}`}
            className="mt-6 inline-block text-sm font-semibold text-indigo-600 hover:text-indigo-800"
          >
            More local shops in {city.name} →
          </Link>
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Questions about {name} in {city.name}
          </h2>
          <div className="mt-6 grid gap-4">
            {faqs.map((faq) => (
              <details
                key={faq.q}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <summary className="cursor-pointer font-semibold">
                  {faq.q}
                </summary>
                <p className="mt-3 text-sm text-slate-600">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
