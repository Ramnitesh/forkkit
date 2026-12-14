import Link from "next/link";
import { notFound } from "next/navigation";

import JsonLd from "@/components/seo/json-ld";
import { getTenantOrigin } from "@/lib/business/navigation";
import { isPublicTenantSlug } from "@/lib/storefront/public-tenants";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  pageMetadata,
  absoluteUrl,
} from "@/lib/marketing/seo";
import {
  firstImage,
  formatPrice,
  loadStoreProfile,
  storeProductUrl,
} from "@/lib/marketing/seo-directory";

export const dynamic = "force-dynamic";

function socialLinks(value) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {}
  }
  return [];
}

function profileUrl(slug) {
  return absoluteUrl(`/stores/${slug}`);
}

function storeFaq(tenant, products) {
  const names = products.slice(0, 5).map((product) => product.name).join(", ");

  return [
    {
      q: `How can I order from ${tenant.name}?`,
      a: `Visit the ${tenant.name} storefront on Indocia, choose your items and send the order directly on WhatsApp.`,
    },
    {
      q: `What products does ${tenant.name} sell?`,
      a: names
        ? `${tenant.name} sells ${names} and more. Browse the full catalogue on the live storefront.`
        : `${tenant.name} publishes its full catalogue on its Indocia storefront.`,
    },
    {
      q: `Is ${tenant.name} on Indocia?`,
      a: `Yes. ${tenant.name} has a live storefront powered by Indocia at ${getTenantOrigin(tenant.slug)}.`,
    },
  ];
}

export async function generateMetadata({ params }) {
  const { slug } = await params;

  if (!isPublicTenantSlug(slug)) {
    return pageMetadata({
      title: "Store not found | Indocia",
      description: "This Indocia storefront is not available.",
      path: `/stores/${slug}`,
      robots: { index: false, follow: true },
    });
  }

  const tenant = await loadStoreProfile(slug);

  if (!tenant) {
    return pageMetadata({
      title: "Store not found | Indocia",
      description: "This Indocia storefront is not available.",
      path: `/stores/${slug}`,
      robots: { index: false, follow: true },
    });
  }

  const productNames = tenant.products.slice(0, 6).map((product) => product.name);

  return pageMetadata({
    title: `${tenant.name} - ${tenant.tagline || "Live storefront"} | Indocia`,
    description:
      tenant.seoDesc ||
      `${tenant.name} is live on Indocia. Browse products, check prices and order directly on WhatsApp at ${getTenantOrigin(tenant.slug)}.`,
    path: `/stores/${tenant.slug}`,
    keywords: [
      tenant.name,
      `${tenant.name} Indocia`,
      `${tenant.name} ${tenant.industry || "store"}`,
      tenant.slug,
      tenant.tagline,
      ...productNames,
      "Indocia store",
      "order online India",
    ].filter(Boolean),
  });
}

export default async function StoreProfilePage({ params }) {
  const { slug } = await params;

  if (!isPublicTenantSlug(slug)) notFound();

  const tenant = await loadStoreProfile(slug);

  if (!tenant) notFound();

  const url = profileUrl(tenant.slug);
  const origin = getTenantOrigin(tenant.slug);
  const faqs = storeFaq(tenant, tenant.products);

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "All stores", path: "/stores" },
        { name: tenant.name, path: `/stores/${tenant.slug}` },
      ]),
      {
        "@type": "LocalBusiness",
        "@id": `${url}#business`,
        name: tenant.name,
        description: tenant.seoDesc || tenant.tagline || `${tenant.name} on Indocia`,
        url: origin,
        image: firstImage(tenant.logo) || firstImage(tenant.banner),
        areaServed: "India",
        sameAs: [url, origin, ...socialLinks(tenant.socialLinks)].filter(Boolean),
      },
      faqJsonLd(faqs),
      {
        "@type": "ItemList",
        numberOfItems: tenant.products.length,
        itemListElement: tenant.products.map((product, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: product.name,
          url: storeProductUrl(product, tenant.slug),
        })),
      },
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
            All stores
          </Link>
          <span className="mx-2">/</span>
          <span className="text-slate-700">{tenant.name}</span>
        </nav>

        <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-center">
          {firstImage(tenant.logo) && (
            <img
              src={firstImage(tenant.logo)}
              alt={tenant.name}
              className="h-20 w-20 rounded-2xl object-cover"
            />
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">
              {tenant.industry || "Store"} on Indocia
            </p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
              {tenant.name} - {tenant.tagline || "Live storefront"}
            </h1>
            <p className="mt-3 max-w-3xl text-base text-slate-600">
              {tenant.seoDesc ||
                `Browse ${tenant.name} products on Indocia and order directly on WhatsApp.`}
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={origin}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Visit {tenant.name} storefront →
          </a>
          <Link
            href="/stores"
            className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
          >
            Explore more stores
          </Link>
        </div>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Products from {tenant.name}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Search by product name to find exactly what {tenant.name} sells.
          </p>

          {tenant.products.length === 0 ? (
            <p className="mt-6 text-slate-600">
              This store has not published any products yet.
            </p>
          ) : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {tenant.products.map((product) => (
                <Link
                  key={product.id}
                  href={`/stores/${tenant.slug}/products/${encodeURIComponent(product.slug || product.id)}`}
                  className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
                >
                  {firstImage(product.images) && (
                    <img
                      src={firstImage(product.images)}
                      alt={product.name}
                      className="mb-4 h-32 w-full rounded-xl object-cover"
                    />
                  )}
                  <h3 className="font-semibold text-slate-900">
                    {product.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                    {product.description || `Buy ${product.name} from ${tenant.name}.`}
                  </p>
                  <p className="mt-auto pt-4 text-sm font-semibold text-indigo-600">
                    {formatPrice(product.discountPrice || product.price) ||
                      "View product"}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="mt-16 rounded-2xl bg-slate-50 p-8">
          <h2 className="text-2xl font-bold tracking-tight">
            About {tenant.name} on Indocia
          </h2>
          <p className="mt-3 text-slate-600">
            {tenant.name} uses Indocia for its online storefront, product
            catalogue and WhatsApp ordering. Customers can browse products,
            compare prices and place orders without installing an app.
          </p>

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {tenant.products.slice(0, 6).map((product) => (
              <Link
                key={product.id}
                href={`/stores/${tenant.slug}/products/${encodeURIComponent(product.slug || product.id)}`}
                className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
              >
                {product.name} at {tenant.name} →
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            Frequently asked questions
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
