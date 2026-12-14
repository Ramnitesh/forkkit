"use client";

import { useEffect, useRef } from "react";
import { readCartCheckout } from "@/lib/orders/cart-checkout";
import { markResourceLinkUsed, readResourceLink } from "@/lib/storefront/resource-link";

/*
 * Turns a scanned table or room into a dine-in order for it. Applied once per
 * checkout, so a shopper who then picks another option keeps it.
 */
export function useLinkedResource({ slug, storefrontModes, setMode, setForm }) {
  /* Read on mount, before this visit writes anything back. */
  const hadCheckout = useRef(null);
  useEffect(() => {
    hadCheckout.current = Boolean(slug && readCartCheckout(slug));
  }, [slug]);

  const takesDineIn = storefrontModes.includes("dine-in");

  useEffect(() => {
    if (!slug || !takesDineIn) return;

    const link = readResourceLink(slug);
    if (!link || (link.cart && hadCheckout.current)) return;

    let cancelled = false;

    fetch(`/api/tenant/${encodeURIComponent(slug)}/resources`)
      .then((response) => (response.ok ? response.json() : { resources: [] }))
      .then(({ resources }) => {
        const resource = (resources || []).find((item) => item.id === link.id);
        if (cancelled || !resource || resource.type === "parking") return;

        setMode("dine-in");
        setForm((current) => ({ ...current, tableNumber: resource.name.slice(0, 40) }));
        markResourceLinkUsed(slug, "cart");
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slug, takesDineIn, setMode, setForm]);
}
