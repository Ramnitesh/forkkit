import Link from "next/link";
import { notFound } from "next/navigation";

import JsonLd from "@/components/seo/json-ld";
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
  const { slug } = await params;
  const matches = await loadProductMatches(slug);
  const canonicalSlug = matches[0]?.slug || slug;
  const name = matches[0]?.name || humanizeRef(slug);
  const storeNames = matches.slice(0, 5).map((item) => item.tenantName);

  return pageMetadata({
    title: `${name} - Buy online from Indocia stores`,
    description:
      storeNames.length > 0
        ? `${name} is available at ${storeNames.join(", ")} on Indocia. Compare prices and order directly from each store.`
        : `Find ${name} on Indocia and order online from local stores in India.`,
    path: `/products/${canonicalSlug}`,
    keywords: [
      name,
      `buy ${name} online`,
      `${name} India`,
      `${name} price`,
      `${name} Indocia`,
      ...storeNames,
      "Indocia",
    ].filter(Boolean),
  });
}

export default async function ProductHubPage({ params }) {
  const { slug } = await params;
  const matches = await loadProductMatches(slug);

  if (!matches.length) notFound();

  const canonicalSlug = matches[0].slug || slug;
  const name = matches[0].name || humanizeRef(slug);
  const url = absoluteUrl(`/products/${canonicalSlug}`);
  const storeNames = [...new Set(matches.map((item) => item.tenantName))];
  const image = firstImage(matches[0].images);
  const prices = matches
    .map((item) => Number(item.discountPrice || item.price))
    .filter((value) => Number.isFinite(value) && value > 0);

  const faqs = [
    {
      q: `Where can I buy ${name} online in India?`,
      a: `${name} is available from ${storeNames.join(", ")} on Indocia. Open a store below to check the latest price and place your order on WhatsApp.`,
    },
    {
      q: `Which Indocia stores sell ${name}?`,
      a: `${storeNames.join(", ")} sell ${name} on their Indocia storefronts.`,
    },
    {
      q: `How do I order ${name} from Indocia?`,
      a: `Choose a store, open its ${name} product page and send the order directly on WhatsApp. No app download is needed.`,
    },
  ];

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Products", path: "/products" },
        { name, path: `/products/${canonicalSlug}` },
      ]),
      {
        "@type": "Product",
        "@id": `${url}#product`,
        name,
        description: matches[0].description || `${name} available on Indocia.`,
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
          <span className="text-slate-700">{name}</span>
        </nav>

        <div className="mt-8 flex flex-col gap-6 sm:flex-row">
          {image && (
            <img
              src={image}
              alt={name}
              className="h-48 w-full rounded-2xl object-cover sm:w-64"
            />
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">
              Product on Indocia
            </p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
              {name} - order online from Indocia stores
            </h1>
            <p className="mt-4 max-w-3xl text-base text-slate-600">
              {matches[0].description ||
                `${name} is sold by ${storeNames.join(", ")} on Indocia. Compare prices and order directly on WhatsApp.`}
            </p>
            {prices.length > 0 && (
              <p className="mt-4 text-lg font-semibold text-indigo-600">
                From {formatPrice(Math.min(...prices))}
              </p>
            )}
          </div>
        </div>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Stores selling {name}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Open a product page to see the price, images and WhatsApp ordering.
          </p>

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
                <p className="mt-2 line-clamp-2 text-sm text-slate-500">
                  {match.description || `Buy ${name} from ${match.tenantName}.`}
                </p>
                <p className="mt-3 text-sm font-semibold text-slate-900">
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
                    About {match.tenantName}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-16 rounded-2xl bg-slate-50 p-8">
          <h2 className="text-2xl font-bold tracking-tight">
            Buy {name} from local stores in India
          </h2>
          <p className="mt-3 text-slate-600">
            Indocia gives every local business its own website and product
            pages. Searching by product name shows you the exact item from
            stores near you, with direct WhatsApp ordering and no app install.
          </p>
          <Link
            href="/stores"
            className="mt-6 inline-block text-sm font-semibold text-indigo-600 hover:text-indigo-800"
          >
            Browse all Indocia stores →
          </Link>
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Questions about {name}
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
