"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";

import { Skeleton } from "@/components/ui/skeleton";

import TemplateRenderer from "@/components/slug/templates/template-renderer";

import StorefrontAccountButton from "@/components/slug/common/storefront-account-button";

import { ShoppingBag, MapPin, Phone, Instagram, Facebook } from "lucide-react";
import { Building2 } from "lucide-react";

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

  /*
   * Set when the storefront cannot be shown: either the platform has
   * suspended the store (403 tenant_suspended) or it doesn't exist
   * (404). Without this the page sits on its loading skeleton forever,
   * because the fetch failure used to be console-only.
   */
  const [unavailable, setUnavailable] = useState(null);

  /* =======================================================
     OUTLET SELECTION (multi-outlet businesses)

     Persisted per slug in localStorage so the customer's choice
     survives navigation. Cleared if the outlet disappears.
  ======================================================= */
  const [outletId, setOutletId] = useState(null);

  useEffect(() => {
    if (!slug) return;

    try {
      setOutletId(localStorage.getItem(`indocia-outlet-${slug}`) || null);
    } catch {
      setOutletId(null);
    }
  }, [slug]);

  const chooseOutlet = (nextOutletId) => {
    setOutletId(nextOutletId);

    try {
      if (nextOutletId) {
        localStorage.setItem(`indocia-outlet-${slug}`, nextOutletId);
      } else {
        localStorage.removeItem(`indocia-outlet-${slug}`);
      }
    } catch {
      /* storage unavailable — selection just won't persist */
    }
  };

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
      .then(async (r) => {
        if (r.status === 403) {
          const body = await r.json().catch(() => ({}));

          setUnavailable({
            reason: "suspended",
            message:
              body?.message ||
              "This store is currently unavailable. Please check back soon.",
          });

          return null;
        }

        if (!r.ok) {
          setUnavailable({
            reason: "missing",
            message: "We could not find this store.",
          });

          return null;
        }

        return r.json();
      })
      .then((d) => {
        if (cancelled || !d) return;

        setData(d);
        setTenant(slug);
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Failed to load storefront:", error);

          setUnavailable({
            reason: "error",
            message: "Something went wrong loading this store.",
          });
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
     OUTLET DATA

     IMPORTANT:
     These calculations must remain before the loading return.
     Hooks cannot be conditionally skipped between renders.
  ========================================================= */

  const outlets = Array.isArray(data?.outlets) ? data.outlets : [];

  const selectedOutlet =
    outlets.find((outlet) => outlet.id === outletId) || null;

  /* =========================================================
     OUTLET-SCOPED CATALOG

     Products without an outlet are available everywhere;
     products bound to an outlet only show when that outlet
     is selected.
  ========================================================= */

  const scopedData = useMemo(() => {
    if (!data || !outletId || outlets.length <= 1) {
      return data;
    }

    return {
      ...data,
      products: (data.products || []).filter(
        (p) => !p.outletId || p.outletId === outletId,
      ),
    };
  }, [data, outletId, outlets.length]);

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

  /*
   * Store unavailable. Rendered instead of the storefront so a
   * suspended store explains itself rather than showing an empty
   * menu or spinning forever.
   */
  if (unavailable) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
        <div className="w-full max-w-sm text-center">
          <div className="text-4xl mb-5">
            {unavailable.reason === "suspended" ? "🔒" : "🛍️"}
          </div>

          <h1 className="text-xl font-bold text-neutral-900">
            {unavailable.reason === "suspended"
              ? "Temporarily unavailable"
              : "Store not found"}
          </h1>

          <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
            {unavailable.message}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen"
      style={{
        background:
          storefrontMode === "web" ? t.accentColor || "#fafafa" : "#f4efe5",
      }}
    >
      {/* =====================================================
          OUTLET SELECTOR (only when the business has 2+)
      ===================================================== */}

      {outlets.length > 1 && (
        <div className="sticky top-0 z-40 flex items-center gap-2 overflow-x-auto bg-black/80 px-4 py-2 text-white backdrop-blur">
          <Building2 className="h-4 w-4 shrink-0" />

          {outlets.map((outlet) => (
            <button
              key={outlet.id}
              type="button"
              onClick={() => chooseOutlet(outlet.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                outletId === outlet.id
                  ? "bg-white text-black"
                  : "bg-white/10 hover:bg-white/20"
              }`}
              title={outlet.address || outlet.name}
            >
              {outlet.name}
            </button>
          ))}
        </div>
      )}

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

            sessionStorage.setItem(
              "indocia-storefront-mode",
              nextMode
            );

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
            storefrontMode === "web"
              ? "Open menu view"
              : "Open web view"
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

        {/* ACCOUNT */}

        <StorefrontAccountButton primaryColor={t.primaryColor} />
      </div>

      {/* =====================================================
          TEMPLATE RENDERER

          This replaces the old huge web/menu JSX.
      ===================================================== */}

      <TemplateRenderer
        data={scopedData}
        slug={slug}
        outletId={outletId}
        selectedOutlet={selectedOutlet}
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
