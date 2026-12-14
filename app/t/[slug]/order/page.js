"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";

import OrderPage from "@/components/slug/pages/order-page";
import { useCart } from "@/lib/storefront/cart-store";
import { productHasOptions } from "@/lib/catalog/product-options";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";

export default function OrderRoute() {
  const params = useParams();
  const slug = params?.slug;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const { items, addItem, removeItem, updateQty } = useCart();
  const { openProduct } = useStorefrontSession();

  /* =========================================================
     LOAD STORE
  ========================================================= */

  useEffect(() => {
    if (!slug) return;

    async function load() {
      try {
        const response = await fetch(`/api/tenant/${slug}`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to load store");
        }

        const json = await response.json();

        setData(json);
      } catch (error) {
        console.error("ORDER PAGE:", error);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [slug]);

  /* =========================================================
     CART COUNTS

     SAME LOGIC AS CLASSIC TEMPLATE

     IMPORTANT:
     Cart store uses `qty`, NOT `quantity`.
  ========================================================= */

  const cartCounts = useMemo(() => {
    return items.reduce((acc, item) => {
      const productId = item.productId;

      if (!productId) return acc;

      acc[productId] = (acc[productId] || 0) + Number(item.qty || 0);

      return acc;
    }, {});
  }, [items]);

  /* =========================================================
     QUICK ADD

     SAME LOGIC AS CLASSIC TEMPLATE
  ========================================================= */

  const quickAdd = (product, categoryIcon) => {
    if (productHasOptions(product)) {
      openProduct({ productId: product.id, catIcon: categoryIcon });
      return;
    }

    const unitPrice = product.discountPrice || product.price;

    addItem({
      productId: product.id,
      name: product.name,
      image: product.images?.[0],
      qty: 1,
      unitPrice,
      variantLabel: null,
      addons: [],
      diet: product.diet || "veg",
      catIcon: categoryIcon || "🍽️",
    });
  };

  /* =========================================================
     LOADING
  ========================================================= */

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-neutral-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-neutral-800" />
      </div>
    );
  }

  /* =========================================================
     NOT FOUND
  ========================================================= */

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center">
        Store not found.
      </div>
    );
  }

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <OrderPage
      data={data}
      slug={slug}
      items={items}
      cartCounts={cartCounts}
      quickAdd={quickAdd}
      removeItem={removeItem}
      updateQty={updateQty}
    />
  );
}
