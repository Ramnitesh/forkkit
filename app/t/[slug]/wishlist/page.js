"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Heart } from "lucide-react";

import IndociaFooter from "@/components/slug/common/indocia-footer";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { useWishlistStore } from "@/lib/storefront/wishlist-store";
import { getTenantUrl } from "@/lib/business/navigation";
import { productRef } from "@/lib/catalog/product-slug";
import { WishlistRow } from "@/components/slug/templates/industry/shared/wishlist-row";
import { useCartQty } from "@/components/slug/templates/industry/shared/cart-qty";
import { useStorefrontCart } from "@/components/slug/templates/industry/shared/cart-add";

/**
 * Every saved product in one place.
 *
 * The wishlist itself is local (ids only), so this page resolves those ids
 * through the public catalogue - stock and price stay live, and a product the
 * store has since deleted simply disappears instead of going stale. Each row
 * can be moved to the cart or removed without touching the other.
 */
export default function WishlistPage() {
  const params = useParams();
  const router = useRouter();

  const slug = params?.slug;

  const { primary } = useTenantTheme();

  const [products, setProducts] = useState([]);
  const [tenantInfo, setTenantInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  const t = useMemo(
    () => ({ primaryColor: primary, ...(tenantInfo || {}) }),
    [primary, tenantInfo],
  );

  const { counts, decrement, increment } = useCartQty();
  const { add } = useStorefrontCart(slug);

  const { ids, remove: removeWish } = useWishlistStore(slug);

  const idsKey = ids.join(",");

  useEffect(() => {
    if (!slug) return undefined;

    if (!idsKey) {
      setProducts([]);
      setLoading(false);

      return undefined;
    }

    let cancelled = false;

    setLoading(true);

    fetch(
      `/api/tenant/${encodeURIComponent(slug)}/products?ids=${encodeURIComponent(
        idsKey,
      )}&limit=48`,
      { cache: "no-store" },
    )
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled) {
          setProducts(data?.products || []);
          setTenantInfo(data?.tenant || null);
        }
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, idsKey]);

  const openProduct = useCallback(
    (product) => {
      router.push(getTenantUrl(slug, `/shop/${productRef(product)}`));
    },
    [router, slug],
  );

  const bump = useCallback(
    (product) => {
      if (!increment(product)) add(product, { catIcon: "🛍️" });
    },
    [add, increment],
  );

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 text-slate-900">
      <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
        <h1 className="text-2xl font-black text-slate-900 md:text-3xl">
          Your wishlist
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {loading
            ? "Loading…"
            : `${products.length} saved item${products.length === 1 ? "" : "s"}`}
        </p>

        {loading ? (
          <div className="mt-6 grid gap-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <Heart className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              Nothing saved yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tap the heart on a product to save it for later.
            </p>
            <Button asChild className="mt-5 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
              <Link href={getTenantUrl(slug, "/shop")}>
                Browse all products
              </Link>
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid gap-3">
            {products.map((product) => (
              <WishlistRow
                key={product.id}
                product={product}
                t={t}
                qty={counts[product.id] || 0}
                onOpen={openProduct}
                onAdd={(item) => add(item, { catIcon: "🛍️" })}
                onIncrement={bump}
                onDecrement={(item) => decrement(item.id)}
                onRemove={removeWish}
              />
            ))}
          </div>
        )}
      </div>

      <IndociaFooter primaryColor={primary} />
    </main>
  );
}
