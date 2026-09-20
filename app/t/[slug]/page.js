"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";

import { Skeleton } from "@/components/ui/skeleton";

import TemplateRenderer from "@/components/slug/templates/template-renderer";

import { ShoppingBag, MapPin, Phone, Instagram, Facebook } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

/* =========================================================
   PAGE
========================================================= */
export default function StorefrontPage() {
  const { slug } = useParams();

  /* =======================================================
     STOREFRONT DATA
  ======================================================= */
  const [data, setData] = useState(null);

  /* =======================================================
     SEARCH / FILTER
  ====================================================== */
  const [q, setQ] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [dietFilter, setDietFilter] = useState("all");

  /* =======================================================
     STOREFRONT MODE
  ======================================================= */

  const [storefrontMode, setStorefrontMode] = useState("web");

  /* =======================================================
     MOBILE CATEGORY
  ======================================================= */

  const [mobileCategoryOpen, setMobileCategoryOpen] = useState(false);

  /* =======================================================
     CATEGORY REFERENCES
  ======================================================= */

  const catRefs = useRef({});

  /* =======================================================
     CART
  ======================================================= */

  const { items, setTenant, addItem, removeItem, updateQty } = useCart();

  /* =========================================================
     LOAD STOREFRONT MODE
  ========================================================= */

  useEffect(() => {
    const urlMode = new URLSearchParams(window.location.search).get("mode");

    if (urlMode) {
      setStorefrontMode(urlMode);
      // sessionStorage.setItem("indocia-storefront-mode", "menu");
      return;
    } else {
      setStorefrontMode("web");
    }

    // const savedMode = sessionStorage.getItem("indocia-storefront-mode");

    // if (savedMode === "menu") {
    //   setStorefrontMode("menu");
    // } else {
    //   setStorefrontMode("web");
    // }
  }, []);

  /* =========================================================
     LOAD STOREFRONT
  ========================================================= */

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;

    fetch(`/api/tenant/${slug}`)
      .then((r) => {
        if (!r.ok) {
          throw new Error(`Failed to load storefront: ${r.status}`);
        }

        return r.json();
      })
      .then((d) => {
        if (cancelled) return;

        setData(d);
        setTenant(slug);
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Failed to load storefront:", error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, setTenant]);

  /* =========================================================
     CART COUNTS
  ========================================================= */

  const cartCounts = useMemo(() => {
    return items.reduce((acc, item) => {
      acc[item.productId] = (acc[item.productId] || 0) + item.qty;

      return acc;
    }, {});
  }, [items]);

  /* =========================================================
     LOADING
  ========================================================= */

  if (!data) {
    return (
      <div className="min-h-screen bg-neutral-50">
        <Skeleton className="h-72 w-full" />

        <div className="container mx-auto space-y-4 p-6">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  const t = data.tenant;

  /* =========================================================
     TOTAL CART ITEMS
  ========================================================= */

  const totalItems = items.reduce((sum, item) => {
    return sum + item.qty;
  }, 0);

  /* =========================================================
     SCROLL TO CATEGORY
  ========================================================= */

  const scrollToCat = (cid) => {
    setActiveCat(cid);

    setMobileCategoryOpen(false);

    if (cid === "all") {
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });

      return;
    }

    setTimeout(() => {
      catRefs.current[cid]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  /* =========================================================
     QUICK ADD
  ========================================================= */

  const quickAdd = (p, cIcon) => {
    const unitPrice = p.discountPrice || p.price;

    addItem({
      productId: p.id,
      name: p.name,
      image: p.images?.[0],
      qty: 1,
      unitPrice,
      variantLabel: null,
      addons: [],
      diet: p.diet || "veg",
      catIcon: cIcon || "🍽️",
    });
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      className="min-h-screen"
      style={{
        background:
          storefrontMode === "web" ? t.accentColor || "#fafafa" : "#f4efe5",
      }}
    >
      {/* =====================================================
          FIXED TOP CONTROLS

          These stay common to every template.
      ===================================================== */}

      <div className="fixed right-4 top-4 z-[100] flex items-center gap-2">
        {/* MODE SWITCH */}

        {/* <button
          type="button"
          onClick={() => {
            const nextMode = storefrontMode === "web" ? "menu" : "web";

            setStorefrontMode(nextMode);

            sessionStorage.setItem("indocia-storefront-mode", nextMode);

            const url = new URL(window.location.href);

            if (nextMode === "menu") {
              url.searchParams.set("mode", "menu");
            } else {
              url.searchParams.delete("mode");
            }

            window.history.replaceState({}, "", url.toString());
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg transition-transform hover:scale-105 active:scale-95"
          aria-label={
            storefrontMode === "web" ? "Open menu view" : "Open web view"
          }
        >
          {storefrontMode === "web" ? "📖" : "🌐"}
        </button> */}

        {/* CART */}

        <Link href={getTenantUrl(slug, "/cart")}>
          <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg">
            <ShoppingBag
              className="h-5 w-5"
              style={{
                color: getReadableTextColor(t.primaryColor),
              }}
            />

            {totalItems > 0 && (
              <span
                className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{
                  background: t.primaryColor,
                  color: getReadableColor(t.primaryColor),
                }}
              >
                {totalItems}
              </span>
            )}
          </div>
        </Link>
      </div>

      {/* =====================================================
          TEMPLATE RENDERER

          THIS REPLACES THE OLD HUGE WEB/MENU JSX.
      ===================================================== */}

      <TemplateRenderer
        data={data}
        slug={slug}
        storefrontMode={storefrontMode}
        businessType={data?.tenant?.template || "restaurant"}
        q={q}
        setQ={setQ}
        activeCat={activeCat}
        setActiveCat={setActiveCat}
        dietFilter={dietFilter}
        setDietFilter={setDietFilter}
        items={items}
        cartCounts={cartCounts}
        quickAdd={quickAdd}
        removeItem={removeItem}
        updateQty={updateQty}
        mobileCategoryOpen={mobileCategoryOpen}
        setMobileCategoryOpen={setMobileCategoryOpen}
        catRefs={catRefs}
        scrollToCat={scrollToCat}
      />

      {/* =====================================================
          COMMON CART BAR

          Keep this outside the template so every template
          gets the same cart behavior.
      ===================================================== */}

      {totalItems > 0 && (
        <motion.div
          initial={{
            y: 100,
          }}
          animate={{
            y: 0,
          }}
          className="fixed bottom-4 left-4 right-4 z-30 md:left-1/2 md:w-96 md:-translate-x-1/2"
        >
          <Link
            href={getTenantUrl(slug, "/cart")}
            onClick={() => {
              const orderStorageKey = slug
                ? `indocia-order-success-${String(slug)}`
                : null;

              if (orderStorageKey) {
                localStorage.removeItem(orderStorageKey);
              }
            }}
          >
            <div
              className="flex cursor-pointer items-center justify-between rounded-2xl px-5 py-3 text-white shadow-2xl"
              style={{
                background: t.primaryColor,
                color: getReadableColor(t.primaryColor),
              }}
            >
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5" />

                <span className="font-semibold">
                  {totalItems} item
                  {totalItems !== 1 ? "s" : ""}
                </span>
              </div>

              <div className="font-bold">View cart →</div>
            </div>
          </Link>
        </motion.div>
      )}
    </div>
  );
}
