import Link from "next/link";
import { notFound } from "next/navigation";

import JsonLd from "@/components/seo/json-ld";
import { getTenantOrigin } from "@/lib/business/navigation";
import { isPublicTenantSlug } from "@/lib/storefront/public-tenants";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  faqJsonLd,
  pageMetadata,
} from "@/lib/marketing/seo";
import {
  firstImage,
  formatPrice,
  loadStoreProduct,
} from "@/lib/marketing/seo-directory";
import { productRef } from "@/lib/catalog/product-slug";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug: tenantSlug, product: productSlug } = await params;

  if (!isPublicTenantSlug(tenantSlug)) {
    return pageMetadata({
      title: "Product not found | Indocia",
      description: "This store product is not available.",
      path: `/stores/${tenantSlug}/products/${productSlug}`,
      robots: { index: false, follow: true },
    });
  }

  const row = await loadStoreProduct(tenantSlug, productSlug);

  if (!row) {
    return pageMetadata({
      title: "Product not found | Indocia",
      description: "This store product is not available.",
      path: `/stores/${tenantSlug}/products/${productSlug}`,
      robots: { index: false, follow: true },
    });
  }

  const ref = productRef(row);
  const name = row.name;
  const title = `${name} | ${row.tenantName} | Indocia`;
  const description = `${name} from ${row.tenantName} on Indocia. View details, price and order directly on WhatsApp.`;
  const image = firstImage(row.images) || firstImage(row.logo);

  return pageMetadata({
    title,
    description,
    path: `/stores/${row.tenantSlug}/products/${ref}`,
    keywords: [
      row.name,
      `${row.name} ${row.tenantName}`,
      `${row.tenantName} ${row.name}`,
      `buy ${row.name} from ${row.tenantName}`,
      row.tenantName,
      row.industry,
      row.tagline,
      "Indocia",
    ].filter(Boolean),
    ...(image
      ? {
          openGraph: {
            title,
            description,
            url: absoluteUrl(`/stores/${row.tenantSlug}/products/${ref}`),
            siteName: `${row.tenantName} | Indocia`,
            locale: "en_IN",
            type: "website",
            images: [{ url: image, alt: row.name }],
          },
        }
      : {}),
  });
}

export default async function StoreProductPage({ params }) {
  const { slug: tenantSlug, product: productSlug } = await params;

  if (!isPublicTenantSlug(tenantSlug)) notFound();

  const row = await loadStoreProduct(tenantSlug, productSlug);

  if (!row) notFound();

  const ref = productRef(row);
  const url = absoluteUrl(`/stores/${row.tenantSlug}/products/${ref}`);
  const storefrontUrl = getTenantOrigin(row.tenantSlug);
  const image = firstImage(row.images) || firstImage(row.logo);
  const price = Number(row.discountPrice ?? row.price);
  const outOfStock = row.available === false || Number(row.stockQty) === 0;
  const name = row.name;

  const faqs = [
    {
      q: `Is ${name} available at ${row.tenantName}?`,
      a: `${name} is listed on the ${row.tenantName} storefront powered by Indocia. Open the storefront to confirm current availability and place your order on WhatsApp.`,
    },
    {
      q: `How do I order ${name} from ${row.tenantName}?`,
      a: `Visit the ${row.tenantName} storefront, open ${name} and send your order directly on WhatsApp. No app download is needed.`,
    },
    {
      q: `Where can I find other stores selling ${name}?`,
      a: `Indocia lists ${name} from multiple local businesses. Browse the product page to compare stores and prices.`,
    },
  ];

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "All stores", path: "/stores" },
        { name: row.tenantName, path: `/stores/${row.tenantSlug}` },
        {
          name,
          path: `/stores/${row.tenantSlug}/products/${ref}`,
        },
      ]),
      {
        "@type": "Product",
        "@id": `${url}#product`,
        name,
        description:
          row.description || `${name} from ${row.tenantName} on Indocia.`,
        ...(image ? { image } : {}),
        url,
        sku: row.id,
        brand: { "@type": "Brand", name: row.tenantName },
        offers: {
          "@type": "Offer",
          priceCurrency: "INR",
          price: Number.isFinite(price) ? price : undefined,
          availability: outOfStock
            ? "https://schema.org/OutOfStock"
            : "https://schema.org/InStock",
          url: storefrontUrl,
          seller: {
            "@type": "Organization",
            name: row.tenantName,
            url: storefrontUrl,
          },
        },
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
          <Link href="/stores" className="hover:text-indigo-600">
            Stores
          </Link>
          <span className="mx-2">/</span>
          <Link
            href={`/stores/${row.tenantSlug}`}
            className="hover:text-indigo-600"
          >
            {row.tenantName}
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
              {row.tenantName} store on Indocia
            </p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
              {name} at {row.tenantName}
            </h1>
            <p className="mt-3 text-base text-slate-600">
              {row.tagline || `${row.tenantName} on Indocia`}
            </p>
            <p className="mt-4 max-w-2xl text-sm text-slate-600">
              {row.description ||
                `${name} is available from ${row.tenantName}. View the full details and order on WhatsApp.`}
            </p>
            {Number.isFinite(price) && price > 0 && (
              <p className="mt-4 text-lg font-semibold text-indigo-600">
                {formatPrice(price)}
              </p>
            )}
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={storefrontUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Visit {row.tenantName} storefront →
          </a>
          <Link
            href={`/products/${ref}`}
            className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
          >
            Other stores selling {name}
          </Link>
          <Link
            href={`/stores/${row.tenantSlug}`}
            className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
          >
            About {row.tenantName}
          </Link>
        </div>

        <section className="mt-16 rounded-2xl bg-slate-50 p-8">
          <h2 className="text-2xl font-bold tracking-tight">
            {name} from {row.tenantName}
          </h2>
          <p className="mt-3 text-slate-600">
            This page is specific to {row.tenantName}. If another Indocia store
            sells {name}, it gets its own page with its own name and price, so
            searching for a store and a product together shows the correct
            result.
          </p>
          <p className="mt-4 text-sm text-slate-500">
            Store: {row.tenantName} · Product: {name} · Powered by Indocia
          </p>
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Questions about {name} at {row.tenantName}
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
