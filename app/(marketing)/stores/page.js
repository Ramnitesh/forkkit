import Link from "next/link";

import JsonLd from "@/components/seo/json-ld";
import { getDb } from "@/lib/core/mongodb";
import { getTenantOrigin } from "@/lib/business/navigation";
import { PUBLIC_TENANT_SLUGS } from "@/lib/storefront/public-tenants";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/marketing/seo";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "All stores | Indocia",
  description:
    "Browse live storefronts built with Indocia - bakeries, cafes, salons, restaurants and local shops taking orders online.",
  path: "/stores",
  keywords: [
    "Indocia stores",
    "live storefronts",
    "online shops India",
    "Indocia",
  ],
});

async function loadStores() {
  try {
    const db = getDb();

    const { rows: tenants } = await db.query(
      `
        SELECT id, slug, name, tagline, logo, industry
        FROM tenants
        WHERE COALESCE(status, 'active') <> 'suspended'
          AND slug IS NOT NULL
          AND TRIM(slug) <> ''
          AND slug = ANY($1::text[])
        ORDER BY name ASC
        LIMIT 500
      `,
      [PUBLIC_TENANT_SLUGS],
    );

    if (!tenants.length) return [];

    const { rows: products } = await db.query(
      `
        SELECT "tenantId", id, slug, name
        FROM (
          SELECT
            p."tenantId",
            p.id,
            p.slug,
            p.name,
            ROW_NUMBER() OVER (
              PARTITION BY p."tenantId" ORDER BY p.name
            ) AS rn
          FROM products p
          WHERE p."tenantId" = ANY($1::text[])
            AND p."available" IS NOT false
        ) ranked
        WHERE rn <= 3
      `,
      [tenants.map((tenant) => tenant.id)],
    );

    return tenants.map((tenant) => ({
      ...tenant,
      products: products.filter((product) => product.tenantId === tenant.id),
    }));
  } catch (error) {
    console.error("Store directory query error:", error);
    return [];
  }
}

export default async function StoresPage() {
  const stores = await loadStores();

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "All stores", path: "/stores" },
      ]),
      {
        "@type": "ItemList",
        numberOfItems: stores.length,
        itemListElement: stores.map((store, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: store.name,
          url: getTenantOrigin(store.slug),
        })),
      },
    ],
  };

  return (
    <>
      <JsonLd data={structuredData} />

      <main className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">
          Indocia store directory
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
          Stores built on Indocia
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-600">
          Real businesses with their own website, products and WhatsApp
          ordering. Open a storefront to see how it works.
        </p>

        {stores.length === 0 ? (
          <p className="mt-10 text-slate-600">
            No storefronts are available right now.
          </p>
        ) : (
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <article
                key={store.id}
                className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  {store.logo ? (
                    <img
                      src={store.logo}
                      alt=""
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-lg font-bold text-indigo-600">
                      {String(store.name || "S").slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold">
                      <Link
                        href={`/stores/${store.slug}`}
                        className="hover:text-indigo-600"
                      >
                        {store.name}
                      </Link>
                    </h2>
                    <p className="truncate text-sm text-slate-500">
                      {store.slug}.indocia.in
                    </p>
                  </div>
                </div>

                {store.tagline && (
                  <p className="mt-4 text-sm text-slate-600">{store.tagline}</p>
                )}

                {store.products.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {store.products.map((product) => (
                      <Link
                        key={product.id}
                        href={`/stores/${store.slug}/products/${encodeURIComponent(product.slug || product.id)}`}
                        className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600"
                      >
                        {product.name}
                      </Link>
                    ))}
                  </div>
                )}

                <div className="mt-auto flex flex-wrap gap-4 pt-6 text-sm font-semibold text-indigo-600">
                  <Link href={`/stores/${store.slug}`}>
                    Store profile →
                  </Link>
                  <a
                    href={getTenantOrigin(store.slug)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-indigo-800"
                  >
                    Visit store →
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
