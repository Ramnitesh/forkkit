import Link from "next/link";

import { loadSearchResults } from "@/lib/marketing/seo-directory";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Search stores and products | Indocia",
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }) {
  const { q } = await searchParams;
  const query = String(q || "").trim();
  const { stores, products } = await loadSearchResults(query);

  return (
    <main className="mx-auto max-w-5xl px-5 py-16 sm:px-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
        Search Indocia stores and products
      </h1>
      <p className="mt-3 text-sm text-slate-600">
        Find a store by name or a product by name across live Indocia storefronts.
      </p>

      <form action="/search" method="get" className="mt-8 max-w-2xl">
        <div className="flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Try 'Royal Bakery' or 'almond danish'"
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

      {query.length < 2 ? (
        <p className="mt-10 text-slate-600">Enter at least 2 characters.</p>
      ) : (
        <div className="mt-12 grid gap-10 md:grid-cols-2">
          <section>
            <h2 className="text-xl font-bold">Stores</h2>
            {stores.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">No stores found.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {stores.map((store) => (
                  <li key={store.slug}>
                    <Link
                      href={`/stores/${store.slug}`}
                      className="font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      {store.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {store.tagline || store.industry || store.slug}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="text-xl font-bold">Products</h2>
            {products.length === 0 ? (
              <p className="mt-4 text-sm text-slate-600">No products found.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {products.map((product) => (
                  <li key={`${product.tenantSlug}-${product.slug}`}>
                    <Link
                      href={`/stores/${product.tenantSlug}/products/${encodeURIComponent(product.slug)}`}
                      className="font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      {product.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Sold by {product.tenantName}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
