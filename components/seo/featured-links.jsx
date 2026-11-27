import Link from "next/link";

import { firstImage } from "@/lib/seo-directory";

export default function FeaturedLinks({ stores, products }) {
  const featuredStores = stores.slice(0, 4);
  const popularProducts = products.slice(0, 8);

  if (!featuredStores.length && !popularProducts.length) return null;

  return (
    <section className="border-t border-white/10 bg-neutral-950 px-5 py-10 text-white sm:px-8 md:py-16">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Explore stores and products on Indocia
        </h2>
        <p className="mt-3 max-w-2xl text-sm text-white/60">
          Every store and product has its own keyword-rich page, so customers
          can find exactly what they are looking for on Google.
        </p>

        <div className="mt-6 grid gap-8 md:mt-10 md:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-widest text-white/50">
              Featured stores
            </h3>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {featuredStores.map((store) => (
                <Link
                  key={store.slug}
                  href={`/stores/${store.slug}`}
                  className="flex items-center gap-3 rounded-xl border border-white/10 p-3 transition hover:border-white/30"
                >
                  {firstImage(store.logo) && (
                    <img
                      src={firstImage(store.logo)}
                      alt=""
                      className="h-9 w-9 rounded-lg object-cover"
                    />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">
                      {store.name}
                    </span>
                    <span className="block truncate text-xs text-white/50">
                      {store.industry || "Store"} on Indocia
                    </span>
                  </span>
                </Link>
              ))}
            </div>
            <Link
              href="/stores"
              className="mt-5 inline-block text-sm font-semibold text-primary hover:text-primary/80"
            >
              See all stores →
            </Link>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-widest text-white/50">
              Popular products
            </h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {popularProducts.map((product) => (
                <Link
                  key={product.slug}
                  href={`/products/${encodeURIComponent(product.slug)}`}
                  className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-white/70 transition hover:border-white/30 hover:text-white"
                >
                  {product.name}
                </Link>
              ))}
            </div>
            <Link
              href="/products"
              className="mt-5 inline-block text-sm font-semibold text-primary hover:text-primary/80"
            >
              Browse all products →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
