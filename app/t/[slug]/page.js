"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";

import { Skeleton } from "@/components/ui/skeleton";

import TemplateRenderer from "@/components/slug/templates/template-renderer";

import { ShoppingBag, MapPin, Phone, Instagram, Facebook } from "lucide-react";
import { Building2 } from "lucide-react";

import { useCart } from "@/lib/cart-store";
import { getTenantUrl, getTenantOrigin } from "@/lib/navigation";
import { getReadableColor } from "@/lib/utils";
import { ALLOWED_TEMPLATES, getTemplateLabel } from "@/lib/templates";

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
     TEMPLATE PREVIEW

     `?preview=<template>` renders a different layout for this
     browser only. It is how the dashboard lets a business look
     at a template before switching, without writing anything.
  ======================================================= */

  const [previewTemplate, setPreviewTemplate] = useState(null);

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
     LOAD TEMPLATE PREVIEW

     Read from window rather than useSearchParams so this page
     does not need a Suspense boundary.
  ========================================================= */

  useEffect(() => {
    try {
      const preview = new URLSearchParams(window.location.search).get("preview");

      if (preview && ALLOWED_TEMPLATES.includes(preview)) {
        setPreviewTemplate(preview);
      }
    } catch {
      /* malformed query — no preview */
    }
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
        /*
         * The wrapper can become a black or white brand surface, so the
         * inherited foreground has to follow it -- every template that does
         * not paint its own root background picks this up.
         */
        color: getReadableColor(
          storefrontMode === "web" ? t.accentColor || "#fafafa" : "#f4efe5",
        ),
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
          TEMPLATE PREVIEW BANNER

          Only shown while previewing `?preview=<template>` so a
          business can see which layout they are looking at and
          how to keep or leave it.
      ===================================================== */}

      {previewTemplate && (
        <div className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-slate-950 px-4 py-2 text-center text-xs text-white">
          <span className="font-bold uppercase tracking-wide text-amber-300">
            Preview
          </span>
          <span className="text-white/80">
            You are viewing the{" "}
            <b className="text-white">{getTemplateLabel(previewTemplate)}</b>{" "}
            layout. Your live store still uses{" "}
            <b className="text-white">{getTemplateLabel(t.template)}</b>.
          </span>
          <a
            href={getTenantOrigin(slug)}
            className="rounded-full bg-white/10 px-3 py-1 font-semibold text-white transition hover:bg-white/20"
          >
            Exit preview
          </a>
        </div>
      )}

      {/* =====================================================
          TEMPLATE RENDERER

          The floating cart and account controls used to live here. They are
          now in the tenant layout, so every page of the store has them --
          this markup was a second copy on one page of it.
      ===================================================== */}

      <TemplateRenderer
        data={scopedData}
        slug={slug}
        outletId={outletId}
        selectedOutlet={selectedOutlet}
        storefrontMode={storefrontMode}
        previewTemplate={previewTemplate}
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
          /*
            Phones carry the cart in the global bottom bar now, so this
            floating bar would sit on top of it; it is desktop-only from
            here on, where the header cart is the only other way in.
          */
          className="fixed bottom-4 left-4 right-4 z-30 hidden md:left-1/2 md:block md:w-96 md:-translate-x-1/2"
        >
          {/*
            Deliberately no longer clears the stored order summary.

            It used to, because the cart rendered the success screen from that
            value and going back to the menu meant it had served its purpose.
            The success state now lives on the account page and is dismissed
            by the customer on the banner itself -- clearing it here would
            throw away a message they had not seen yet.
          */}
          <Link href={getTenantUrl(slug, "/cart")}>
            <div
              className="flex cursor-pointer items-center justify-between rounded-2xl px-5 py-3 shadow-2xl"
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
