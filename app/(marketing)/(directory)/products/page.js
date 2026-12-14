import Link from "next/link";

import JsonLd from "@/components/seo/json-ld";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/marketing/seo";
import { loadProductIndex } from "@/lib/marketing/seo-directory";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "Products - Shop by product name | Indocia",
  description:
    "Find products by name across Indocia storefronts. Browse cakes, coffee, fashion, gifts and everyday essentials from local businesses in India.",
  path: "/products",
  keywords: [
    "products by name India",
    "buy online Indocia",
    "local shop products",
    "Indocia products",
    "Indocia",
  ],
});

export default async function ProductsIndexPage() {
  const products = await loadProductIndex();

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Products", path: "/products" },
      ]),
      {
        "@type": "ItemList",
        numberOfItems: products.length,
        itemListElement: products.map((product, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: product.name,
          url: `https://indocia.in/products/${encodeURIComponent(product.slug)}`,
        })),
      },
    ],
  };

  return (
    <>
      <JsonLd data={structuredData} />

      <main className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">
          Indocia product directory
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
          Find any product by name
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-600">
          Search a product name to see which Indocia stores sell it, compare
          prices and open the exact product page.
        </p>

        <form action="/search" method="get" className="mt-8 max-w-xl">
          <div className="flex gap-2">
            <input
              type="search"
              name="q"
              required
              placeholder="Search a product or store name"
              className="min-w-0 flex-1 rounded-full border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Search
            </button>
          </div>
        </form>

        {products.length === 0 ? (
          <p className="mt-10 text-slate-600">No products are available yet.</p>
        ) : (
          <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <Link
                key={product.slug}
                href={`/products/${encodeURIComponent(product.slug)}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm transition hover:border-indigo-300 hover:text-indigo-600"
              >
                <span className="font-medium">{product.name}</span>
                <span className="text-xs text-slate-500">
                  {product.storeCount} {product.storeCount === 1 ? "store" : "stores"}
                </span>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
