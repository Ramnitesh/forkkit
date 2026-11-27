"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Plus, Minus, ChevronLeft, ChevronRight } from "lucide-react";
import { getTenantUrl } from "@/lib/navigation";
import { productRef } from "@/lib/product-slug";
import { DietSymbol } from "@/components/slug/common/diet-symbol";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { normalizeProductValue } from "@/lib/product-types";
import { resolveProductLabel } from "@/lib/storefront-settings";
import {
  LabelChips,
  productLabelValueText,
} from "@/components/slug/common/product-label";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

/* =========================================================
   HELPERS
========================================================= */

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const getDiscountPercent = (product) => {
  if (!product?.discountPrice || !product?.price) {
    return null;
  }

  const discount = Math.round(
    100 - (Number(product.discountPrice) / Number(product.price)) * 100,
  );

  return discount > 0 ? discount : null;
};

/* =========================================================
   PAGE / SWIPE SETTINGS
========================================================= */

const MENU_WHEEL_THRESHOLD = 45;
const MENU_WHEEL_RESET_MS = 280;

/* =========================================================
   CATEGORY SECTION
========================================================= */

function CategorySection({
  typeMode,
  productLabel,
  category,
  categoryIndex,
  slug,
  t,
  items,
  cartCounts,
  quickAdd,
  removeItem,
  updateQty,
}) {
  const products = category.products || [];

  const boxed = categoryIndex % 2 === 0;

  /* Product names open the detail sheet instead of navigating. */
  const { openProduct } = useStorefrontSession();

  return (
    <motion.section
      initial={{
        opacity: 0,
        y: 5,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        duration: 0.2,
      }}
      className={[
        "relative min-w-0",
        boxed
          ? [
              "rounded-none",
              "border-[clamp(1px,0.15vw,2px)]",
              "border-[#ead8c7]",
              "px-[clamp(5px,0.7vw,14px)]",
              "pb-[clamp(7px,0.8vw,15px)]",
              "pt-[clamp(6px,0.55vw,10px)]",
            ].join(" ")
          : ["px-[clamp(1px,0.1vw,3px)]", "pb-[clamp(6px,0.6vw,10px)]"].join(
              " ",
            ),
      ].join(" ")}
    >
      {/* CATEGORY TITLE */}

      <div className="relative mb-[clamp(7px,0.7vw,13px)]">
        <div
          className={[
            "absolute left-0 top-1/2",
            "h-[clamp(17px,1.5vw,25px)]",
            "-translate-y-1/2",
            "w-[72%]",
            "max-w-[240px]",
            "opacity-90",
          ].join(" ")}
          style={{
            background: t?.accentColor || "#ead9ca",
            clipPath: "polygon(0 8%, 92% 0, 100% 48%, 91% 90%, 3% 100%)",
          }}
        />

        <h3
          className={[
            "relative z-10 inline-block px-1",
            "font-serif font-medium",
            "leading-none tracking-wide",
            "text-[clamp(14px,1.4vw,21px)]",
          ].join(" ")}
          style={{
            fontFamily:
              '"Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive',
            color: getReadableColor(t?.accentColor || "#ead9ca"),
          }}
        >
          {category.icon ? `${category.icon} ` : ""}
          {category.name}
        </h3>
      </div>

      {/* PRODUCTS */}

      <div className="space-y-[clamp(7px,0.75vw,13px)]">
        {products.map((p) => {
          const discountPercent = getDiscountPercent(p);

          const qty = cartCounts?.[p.id] || 0;

          const requiresCustomization = Boolean(
            p.variants?.length || p.addons?.length || p.isEggOption,
          );

          const cartItem = items?.find(
            (item) =>
              item.productId === p.id &&
              !item.variantLabel &&
              !item.addons?.length,
          );

          const productUrl = getTenantUrl(
            slug,
            `/product/${productRef(p)}?cat=${encodeURIComponent(category.name || "")}`,
          );

          return (
            <div
              key={p.id}
              className={[
                "group relative min-w-0",
                !p.available ? "opacity-60" : "",
              ].join(" ")}
            >
              {/* PRODUCT HEADER */}

              <div className="flex min-w-0 items-start gap-[clamp(3px,0.4vw,6px)]">
                {typeMode === "diet" && (
                  <div className="pt-[1px]">
                    <DietSymbol
                      diet={normalizeProductValue(p?.diet, productLabel.kind)}
                      title={productLabelValueText(t, p?.diet)}
                    />
                  </div>
                )}

                {typeMode === "gender" && (
                  <span className="shrink-0 rounded-full bg-[#f3f3f3] px-1.5 py-[1px] text-[9px] font-bold uppercase tracking-wide text-[#353535]">
                    {productLabelValueText(t, p?.diet)}
                  </span>
                )}

                <Link
                  href={productUrl}
                  onClick={(event) => {
                    event.preventDefault();

                    openProduct({
                      productId: p.id,
                      catIcon: category.icon,
                    });
                  }}
                  className={[
                    "min-w-0 flex-1",
                    "font-sans font-medium uppercase",
                    "leading-[1.25]",
                    "tracking-[0.005em]",
                    "text-[#353535]",
                    "hover:underline",
                    "text-[clamp(8px,0.82vw,13px)]",
                  ].join(" ")}
                >
                  {p.name}
                </Link>

                <div
                  className={[
                    "ml-auto shrink-0",
                    "pl-[clamp(3px,0.4vw,6px)]",
                    "text-right",
                  ].join(" ")}
                >
                  <div
                    className={[
                      "whitespace-nowrap",
                      "font-sans font-medium text-[#303030]",
                      "text-[clamp(8px,0.82vw,13px)]",
                    ].join(" ")}
                  >
                    {inr(p.discountPrice || p.price)}
                  </div>

                  {p.discountPrice && discountPercent && (
                    <div
                      className={[
                        "mt-0.5 font-bold uppercase text-emerald-700",
                        "text-[clamp(5px,0.48vw,7px)]",
                      ].join(" ")}
                    >
                      {discountPercent}% off
                    </div>
                  )}
                </div>
              </div>

              <div className="flex w-full items-center justify-between gap-2">
                {/* DESCRIPTION */}
                <div className="min-w-0 flex-1">
                  {p.description && (
                    <div
                      className={[
                        "ml-[clamp(17px,1.6vw,23px)]",
                        "mt-0.5",
                        "leading-[1.3]",
                        "text-[#77736e]",
                        "text-[clamp(7px,0.68vw,11px)]",
                      ].join(" ")}
                    >
                      {p.description}
                    </div>
                  )}
                </div>

                {/* ACTION - ALWAYS RIGHT */}
                <div
                  className={[
                    "shrink-0",
                    "flex items-center justify-end gap-1",
                    "mt-[clamp(3px,0.35vw,6px)]",
                  ].join(" ")}
                >
                  {!p.available ? (
                    <span
                      className={[
                        "font-bold uppercase tracking-wider text-red-500",
                        "text-[clamp(6px,0.52vw,8px)]",
                      ].join(" ")}
                    >
                      Unavailable
                    </span>
                  ) : requiresCustomization ? (
                    <Link
                      href={productUrl}
                      onClick={(event) => {
                        event.preventDefault();

                        openProduct({
                          productId: p.id,
                          catIcon: category.icon,
                        });
                      }}
                    >
                      <Button
                        size="sm"
                        className={[
                          "rounded-md",
                          "h-[clamp(21px,1.75vw,25px)]",
                          "px-[clamp(5px,0.55vw,8px)]",
                          "text-[clamp(6px,0.52vw,8px)]",
                        ].join(" ")}
                        style={{
                          background: t.primaryColor,
                          color: getReadableColor(t.primaryColor),
                        }}
                      >
                        Customize
                      </Button>
                    </Link>
                  ) : qty > 0 ? (
                    <div
                      className={[
                        "flex overflow-hidden rounded-md border bg-white",
                        "h-[clamp(21px,1.75vw,25px)]",
                      ].join(" ")}
                      style={{
                        borderColor: getReadableTextColor(
                          t.primaryColor,
                          "#ffffff",
                        ),
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => {
                          if (!cartItem) {
                            return;
                          }

                          if (cartItem.qty > 1) {
                            updateQty(cartItem.lineId, cartItem.qty - 1);
                          } else {
                            removeItem(cartItem.lineId);
                          }
                        }}
                        className={[
                          "flex items-center justify-center",
                          "w-[clamp(20px,1.65vw,25px)]",
                          "hover:bg-neutral-100",
                        ].join(" ")}
                      >
                        <Minus
                          className={[
                            "h-[clamp(8px,0.7vw,10px)]",
                            "w-[clamp(8px,0.7vw,10px)]",
                          ].join(" ")}
                        />
                      </button>

                      <span
                        className={[
                          "flex items-center justify-center font-bold",
                          "w-[clamp(20px,1.65vw,25px)]",
                          "text-[clamp(7px,0.58vw,9px)]",
                        ].join(" ")}
                      >
                        {qty}
                      </span>

                      <button
                        type="button"
                        aria-label={`Add another ${p.name}`}
                        onClick={() => quickAdd(p, category.icon)}
                        className={[
                          "flex items-center justify-center",
                          "w-[clamp(20px,1.65vw,25px)]",
                        ].join(" ")}
                        style={{
                          background: t.primaryColor,
                          color: getReadableColor(t.primaryColor),
                        }}
                      >
                        <Plus
                          className={[
                            "h-[clamp(8px,0.7vw,10px)]",
                            "w-[clamp(8px,0.7vw,10px)]",
                          ].join(" ")}
                        />
                      </button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => quickAdd(p, category.icon)}
                      className={[
                        "rounded-md",
                        "h-[clamp(21px,1.75vw,25px)]",
                        "px-[clamp(5px,0.55vw,8px)]",
                        "text-[clamp(6px,0.52vw,8px)]",
                      ].join(" ")}
                      style={{
                        background: t.primaryColor,
                        color: getReadableColor(t.primaryColor),
                      }}
                    >
                      <Plus
                        className={[
                          "mr-0.5",
                          "h-[clamp(8px,0.65vw,10px)]",
                          "w-[clamp(8px,0.65vw,10px)]",
                        ].join(" ")}
                      />
                      Add
                    </Button>
                  )}
                </div>
              </div>

              <div
                className={[
                  "mt-[clamp(6px,0.65vw,10px)]",
                  "border-b border-dashed border-[#ded6cd]",
                ].join(" ")}
              />
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}

/* =========================================================
   MENU MODE
========================================================= */

export default function MenuMode({
  data,
  slug,
  storefrontMode,
  q,
  setActiveCat,
  dietFilter,
  setDietFilter,
  items,
  cartCounts,
  quickAdd,
  removeItem,
  updateQty,
  t,
}) {
  const diaryRef = useRef(null);
  const audioRef = useRef(null);

  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);

  const wheelAccumulationRef = useRef(0);
  const wheelSoundPlayedRef = useRef(false);
  const wheelResetTimerRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(0);
  const [activeCategory, setActiveCategory] = useState("all");
  const [soundEnabled] = useState(true);

  const categories = Array.isArray(data?.categories) ? data.categories : [];

  const products = Array.isArray(data?.products) ? data.products : [];

  const productLabel = resolveProductLabel(t);

  const typeMode = productLabel.enabled ? productLabel.kind : null;

  /* =========================================================
     FILTER MENU
  ========================================================= */

  const filteredMenu = useMemo(() => {
    const result = {};

    categories.forEach((category) => {
      result[category.id] = [];
    });

    products.forEach((product) => {
      if (
        q &&
        !product.name?.toLowerCase().includes(q.toLowerCase()) &&
        !product.description?.toLowerCase().includes(q.toLowerCase())
      ) {
        return;
      }

      if (typeMode === "gender") {
        const serviceType = normalizeProductValue(product.diet, productLabel.kind);

        if (
          ["men", "women"].includes(dietFilter) &&
          serviceType !== dietFilter &&
          serviceType !== "unisex"
        ) {
          return;
        }
      } else if (typeMode === "diet") {
        const diet = normalizeProductValue(product.diet, productLabel.kind);

        if (["veg", "nonveg"].includes(dietFilter) && diet !== dietFilter) {
          return;
        }
      }

      if (result[product.categoryId]) {
        result[product.categoryId].push(product);
      }
    });

    return result;
  }, [categories, products, q, dietFilter]);

  /* =========================================================
     VISIBLE CATEGORIES
  ========================================================= */

  const visibleCategories = useMemo(() => {
    return categories
      .map((category) => ({
        ...category,
        products: filteredMenu[category.id] || [],
      }))
      .filter((category) => category.products.length > 0);
  }, [categories, filteredMenu]);

  /* =========================================================
     BUILD PAGES
  ========================================================= */

  const pages = useMemo(() => {
    if (!visibleCategories.length) {
      return [];
    }

    const PRODUCTS_PER_COLUMN = 10;
    const PRODUCTS_PER_PAGE = PRODUCTS_PER_COLUMN * 2;

    const productFlow = [];

    visibleCategories.forEach((category) => {
      category.products.forEach((product) => {
        productFlow.push({
          product,
          category,
        });
      });
    });

    if (!productFlow.length) {
      return [];
    }

    const result = [];

    for (
      let pageStart = 0;
      pageStart < productFlow.length;
      pageStart += PRODUCTS_PER_PAGE
    ) {
      const pageItems = productFlow.slice(
        pageStart,
        pageStart + PRODUCTS_PER_PAGE,
      );

      const leftItems = pageItems.slice(0, PRODUCTS_PER_COLUMN);

      const rightItems = pageItems.slice(
        PRODUCTS_PER_COLUMN,
        PRODUCTS_PER_PAGE,
      );

      const buildColumn = (items) => {
        const column = [];

        items.forEach(({ product, category }) => {
          const lastCategory = column[column.length - 1];

          if (lastCategory && String(lastCategory.id) === String(category.id)) {
            lastCategory.products.push(product);
          } else {
            column.push({
              ...category,
              products: [product],
            });
          }
        });

        return column;
      };

      result.push({
        left: buildColumn(leftItems),
        right: buildColumn(rightItems),
      });
    }

    return result;
  }, [visibleCategories]);

  /* =========================================================
     AUDIO
  ========================================================= */

  const unlockAudio = () => {
    if (!soundEnabled) {
      return;
    }

    try {
      if (!audioRef.current) {
        const audio = new Audio("/paper.mp3");

        audio.preload = "auto";
        audio.volume = 0.65;

        audioRef.current = audio;
      }

      if (audioRef.current.paused) {
        audioRef.current.load();
      }
    } catch {
      /* Ignore */
    }
  };

  const playSound = () => {
    if (!soundEnabled) {
      return;
    }

    try {
      if (!audioRef.current) {
        audioRef.current = new Audio("/paper.mp3");

        audioRef.current.preload = "auto";
        audioRef.current.volume = 0.65;
      }

      const audio = audioRef.current;

      audio.pause();
      audio.currentTime = 0;

      const playPromise = audio.play();

      if (playPromise) {
        playPromise.catch(() => {});
      }
    } catch {
      /* Audio must never break menu rendering */
    }
  };

  /* =========================================================
     SCROLL TO PAGE
  ========================================================= */

  const scrollToPage = (pageIndex, withSound = true) => {
    if (!diaryRef.current || !pages.length) {
      return;
    }

    const nextPage = Math.max(0, Math.min(pageIndex, pages.length - 1));

    if (nextPage === currentPage) {
      return;
    }

    if (withSound) {
      playSound();
    }

    setCurrentPage(nextPage);

    diaryRef.current.scrollTo({
      left: diaryRef.current.clientWidth * nextPage,
      behavior: "smooth",
    });

    const firstCategory =
      pages[nextPage]?.left?.[0] || pages[nextPage]?.right?.[0];

    if (firstCategory) {
      setActiveCategory(firstCategory.id);
    }
  };

  const nextPage = () => {
    if (currentPage < pages.length - 1) {
      scrollToPage(currentPage + 1, true);
    }
  };

  const previousPage = () => {
    if (currentPage > 0) {
      scrollToPage(currentPage - 1, true);
    }
  };

  /* =========================================================
     TOUCH SWIPE
  ========================================================= */

  const handleTouchStart = (event) => {
    unlockAudio();

    const touch = event.touches?.[0];

    if (!touch) {
      return;
    }

    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
  };

  const handleTouchEnd = (event) => {
    const touch = event.changedTouches?.[0];

    if (!touch) {
      return;
    }

    if (touchStartXRef.current === null || touchStartYRef.current === null) {
      return;
    }

    const deltaX = touch.clientX - touchStartXRef.current;

    const deltaY = touch.clientY - touchStartYRef.current;

    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(deltaY) > Math.abs(deltaX)) {
      return;
    }

    if (Math.abs(deltaX) < MENU_WHEEL_THRESHOLD) {
      return;
    }

    if (deltaX < 0) {
      nextPage();
    } else {
      previousPage();
    }
  };

  /* =========================================================
     TRACKPAD / WHEEL
  ========================================================= */

  const handleWheel = (event) => {
    const deltaX = Number(event.deltaX) || 0;
    const deltaY = Number(event.deltaY) || 0;

    if (!deltaX) {
      return;
    }

    if (Math.abs(deltaX) < Math.abs(deltaY) * 0.65) {
      return;
    }

    unlockAudio();

    wheelAccumulationRef.current += Math.abs(deltaX);

    if (wheelResetTimerRef.current) {
      clearTimeout(wheelResetTimerRef.current);
    }

    wheelResetTimerRef.current = setTimeout(() => {
      wheelAccumulationRef.current = 0;
      wheelSoundPlayedRef.current = false;
    }, MENU_WHEEL_RESET_MS);

    if (
      wheelAccumulationRef.current >= MENU_WHEEL_THRESHOLD &&
      !wheelSoundPlayedRef.current
    ) {
      wheelSoundPlayedRef.current = true;

      playSound();
    }
  };

  /* =========================================================
     HANDLE DIARY SCROLL
  ========================================================= */

  const handleDiaryScroll = () => {
    if (!diaryRef.current) {
      return;
    }

    const width = diaryRef.current.clientWidth;

    if (!width) {
      return;
    }

    const page = Math.round(diaryRef.current.scrollLeft / width);

    if (page >= 0 && page < pages.length && page !== currentPage) {
      setCurrentPage(page);

      const firstCategory = pages[page]?.left?.[0] || pages[page]?.right?.[0];

      if (firstCategory) {
        setActiveCategory(firstCategory.id);
      }
    }
  };

  /* =========================================================
     KEEP PAGE INDEX VALID
  ========================================================= */

  useEffect(() => {
    if (!pages.length) {
      setCurrentPage(0);
      return;
    }

    if (currentPage >= pages.length) {
      const lastPage = pages.length - 1;

      setCurrentPage(lastPage);

      requestAnimationFrame(() => {
        diaryRef.current?.scrollTo({
          left: diaryRef.current.clientWidth * lastPage,
          behavior: "smooth",
        });
      });
    }
  }, [pages.length, currentPage]);

  /* =========================================================
     RESET AFTER SEARCH / FILTER
  ========================================================= */

  useEffect(() => {
    setCurrentPage(0);

    requestAnimationFrame(() => {
      diaryRef.current?.scrollTo({
        left: 0,
        behavior: "smooth",
      });
    });

    const firstCategory = pages[0]?.left?.[0] || pages[0]?.right?.[0];

    if (firstCategory) {
      setActiveCategory(firstCategory.id);
    }
  }, [q, dietFilter]);

  /* =========================================================
     CLEANUP
  ========================================================= */

  useEffect(() => {
    return () => {
      if (wheelResetTimerRef.current) {
        clearTimeout(wheelResetTimerRef.current);
      }

      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
          audioRef.current.src = "";
          audioRef.current.load();
        } catch {
          /* Ignore */
        }
      }
    };
  }, []);

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      className="min-h-screen overflow-hidden"
      style={{
        background:
          "linear-gradient(135deg,#e8ddcc 0%,#f8f2e8 50%,#e6d9c5 100%)",
      }}
      onPointerDownCapture={unlockAudio}
      onClickCapture={unlockAudio}
    >
      <div
        className={[
          "container mx-auto",
          "px-[clamp(8px,1vw,16px)]",
          "py-[clamp(8px,1.2vw,20px)]",
        ].join(" ")}
      >
        <div className="relative">
          {/* PAGE SHADOW */}

          <div
            className={[
              "pointer-events-none absolute",
              "-bottom-4 left-[clamp(8px,1vw,12px)]",
              "right-[clamp(8px,1vw,12px)]",
              "h-7 rounded-full",
              "bg-black/20 blur-lg",
            ].join(" ")}
          />

          {/* =================================================
              DIARY PAGES
          ================================================= */}

          <div
            ref={diaryRef}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onWheel={handleWheel}
            onScroll={handleDiaryScroll}
            className={[
              "relative flex w-full",
              "overflow-x-auto",
              "snap-x snap-mandatory",
              "scroll-smooth",
              "no-scrollbar",
            ].join(" ")}
            style={{
              overscrollBehaviorX: "contain",
              WebkitOverflowScrolling: "touch",
              touchAction: "pan-x pan-y",
              scrollbarWidth: "none",
            }}
          >
            {!pages.length ? (
              <div className="w-full shrink-0 snap-center">
                <div
                  className={[
                    "relative min-h-[620px]",
                    "overflow-hidden",
                    "rounded-2xl",
                    "border border-[#d5c5ad]",
                    "bg-[#fffdf7]",
                    "shadow-[0_12px_35px_rgba(70,50,25,0.15)]",
                  ].join(" ")}
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-[0.16]"
                    style={{
                      backgroundImage:
                        "radial-gradient(#8f7b60 .55px,transparent .55px)",
                      backgroundSize: "9px 9px",
                    }}
                  />

                  <div className="pointer-events-none absolute inset-y-0 left-8 w-px bg-red-200/70 sm:left-14" />

                  <div className="flex min-h-[620px] items-center justify-center px-8 text-center">
                    <div>
                      <div className="text-[clamp(32px,4vw,50px)]">🍽️</div>

                      <h2
                        className={[
                          "mt-3 font-serif font-bold text-neutral-800",
                          "text-[clamp(17px,1.7vw,24px)]",
                        ].join(" ")}
                      >
                        No items found
                      </h2>

                      <p
                        className={[
                          "mt-1.5 text-neutral-500",
                          "text-[clamp(9px,0.8vw,12px)]",
                        ].join(" ")}
                      >
                        Try another search or filter.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              pages.map((page, pageIndex) => (
                <div
                  key={`page-${pageIndex}`}
                  className="w-full shrink-0 snap-center"
                >
                  <div
                    className={[
                      "relative flex h-full",
                      "min-h-[680px]",
                      "flex-col",
                      "overflow-hidden",
                      "rounded-2xl",
                      "border border-[#d5c5ad]",
                      "bg-[#fffdf7]",
                      "shadow-[0_12px_35px_rgba(70,50,25,0.15)]",
                    ].join(" ")}
                  >
                    {/* PAPER TEXTURE */}

                    <div
                      className="pointer-events-none absolute inset-0 opacity-[0.14]"
                      style={{
                        backgroundImage:
                          "radial-gradient(#8f7b60 .55px,transparent .55px)",
                        backgroundSize: "9px 9px",
                      }}
                    />

                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/50 via-transparent to-[#e7dccd]/30" />

                    {/* BOOK SHADOW */}

                    <div className="pointer-events-none absolute inset-y-0 left-0 w-[clamp(20px,2.5vw,45px)] bg-gradient-to-r from-black/[0.09] to-transparent" />

                    {/* RED NOTEBOOK LINE */}

                    <div className="pointer-events-none absolute inset-y-0 left-[clamp(20px,2.5vw,45px)] w-px bg-red-200/75" />

                    {/* =================================================
                        PAGE CONTENT
                    ================================================= */}

                    <div
                      className={[
                        "relative flex flex-1 flex-col",
                        "px-[clamp(12px,2vw,28px)]",
                        "py-[clamp(14px,2vw,28px)]",
                        "pl-[clamp(30px,4vw,62px)]",
                      ].join(" ")}
                    >
                      {/* HEADER */}

                      <div
                        className={[
                          "text-center",
                          "mb-[clamp(12px,1.8vw,24px)]",
                        ].join(" ")}
                      >
                        <div
                          className={[
                            "uppercase",
                            "tracking-[0.35em]",
                            "text-[#999087]",
                            "text-[clamp(6px,0.65vw,10px)]",
                          ].join(" ")}
                        >
                          {t?.name || "MENU"}
                        </div>

                        <h2
                          className={[
                            "mt-1",
                            "font-serif font-semibold",
                            "tracking-[0.14em]",
                            "text-[#383431]",
                            "text-[clamp(21px,2.4vw,31px)]",
                          ].join(" ")}
                        >
                          MENU
                        </h2>

                        <div
                          className={[
                            "mx-auto mt-[clamp(6px,0.8vw,11px)]",
                            "flex max-w-[140px]",
                            "items-center justify-center",
                            "gap-[clamp(4px,0.6vw,8px)]",
                          ].join(" ")}
                        >
                          <div
                            className="h-px flex-1"
                            style={{
                              background: getReadableTextColor(
                                t?.accentColor || "#d4c4ae",
                                "#fffdf7",
                              ),
                            }}
                          />

                          <span
                            style={{
                              color: getReadableTextColor(
                                t?.accentColor || "#d4c4ae",
                                "#fffdf7",
                              ),
                            }}
                            className="text-[clamp(6px,0.6vw,9px)]"
                          >
                            ✦
                          </span>

                          <div
                            className="h-px flex-1"
                            style={{
                              background: getReadableTextColor(
                                t?.accentColor || "#d4c4ae",
                                "#fffdf7",
                              ),
                            }}
                          />
                        </div>
                      </div>

                      {/* =================================================
                          TWO COLUMN CATEGORY LAYOUT
                      ================================================= */}

                      <div
                        className={[
                          "grid grid-cols-2",
                          "gap-[clamp(7px,1.2vw,20px)]",
                          "md:items-start",
                          "md:gap-x-[clamp(12px,2vw,32px)]",
                        ].join(" ")}
                      >
                        {/* LEFT COLUMN */}

                        <div
                          className={[
                            "flex flex-col",
                            "gap-[clamp(8px,1.2vw,20px)]",
                          ].join(" ")}
                        >
                          {page.left.map((category, categoryIndex) => (
                            <CategorySection
                              key={category.id}
                              typeMode={typeMode}
                              productLabel={productLabel}
                              category={category}
                              categoryIndex={categoryIndex}
                              slug={slug}
                              t={t}
                              items={items}
                              cartCounts={cartCounts}
                              quickAdd={quickAdd}
                              removeItem={removeItem}
                              updateQty={updateQty}
                            />
                          ))}
                        </div>

                        {/* RIGHT COLUMN */}

                        <div
                          className={[
                            "flex flex-col",
                            "gap-[clamp(8px,1.2vw,20px)]",
                          ].join(" ")}
                        >
                          {page.right.map((category, categoryIndex) => (
                            <CategorySection
                              key={category.id}
                              typeMode={typeMode}
                              productLabel={productLabel}
                              category={category}
                              categoryIndex={categoryIndex}
                              slug={slug}
                              t={t}
                              items={items}
                              cartCounts={cartCounts}
                              quickAdd={quickAdd}
                              removeItem={removeItem}
                              updateQty={updateQty}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* =================================================
                        PAGE FOOTER
                    ================================================= */}

                    <div
                      className={[
                        "text-center",
                        "mb-[clamp(8px,1vw,14px)]",
                      ].join(" ")}
                    >
                      <div
                        className={[
                          "flex items-center justify-center",
                          "gap-[clamp(5px,0.7vw,9px)]",
                        ].join(" ")}
                      >
                        <div
                          className={[
                            "h-px",
                            "w-[clamp(25px,4vw,50px)]",
                            "bg-[#d5c6b2]",
                          ].join(" ")}
                        />

                        <span className="text-[clamp(6px,0.6vw,8px)] text-[#b5a38c]">
                          ✦
                        </span>

                        <div
                          className={[
                            "h-px",
                            "w-[clamp(25px,4vw,50px)]",
                            "bg-[#d5c6b2]",
                          ].join(" ")}
                        />
                      </div>

                      <div
                        className={[
                          "mt-1.5 uppercase",
                          "tracking-[0.2em]",
                          "text-[#aaa198]",
                          "text-[clamp(6px,0.55vw,8px)]",
                        ].join(" ")}
                      >
                        Page {pageIndex + 1} of {pages.length}
                      </div>

                      <div
                        className={[
                          "mt-1 font-serif italic text-[#aaa198]",
                          "text-[clamp(7px,0.65vw,10px)]",
                        ].join(" ")}
                      >
                        {t?.tagline || "Made with love ❤️"}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* =================================================
              PAGE NAVIGATION
          ================================================= */}

          {pages.length > 1 && (
            <div
              className={[
                "flex items-center justify-center",
                "gap-[clamp(7px,1vw,12px)]",
                "mt-[clamp(7px,1vw,14px)]",
              ].join(" ")}
            >
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={currentPage <= 0}
                onClick={previousPage}
                className={[
                  "rounded-full",
                  "border-[#cdbda5]",
                  "bg-[#fffdf7]",
                  "shadow-sm",
                  "h-[clamp(29px,2.6vw,36px)]",
                  "w-[clamp(29px,2.6vw,36px)]",
                ].join(" ")}
                aria-label="Previous menu page"
              >
                <ChevronLeft
                  className={[
                    "h-[clamp(12px,1.2vw,17px)]",
                    "w-[clamp(12px,1.2vw,17px)]",
                  ].join(" ")}
                />
              </Button>

              <div
                className={[
                  "flex items-center",
                  "gap-[clamp(3px,0.45vw,6px)]",
                ].join(" ")}
              >
                {pages.map((_page, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => scrollToPage(index, true)}
                    aria-label={`Go to menu page ${index + 1}`}
                    className={[
                      "h-1.5 rounded-full transition-all",
                      index === currentPage
                        ? "w-[clamp(17px,1.8vw,24px)]"
                        : "w-1.5 bg-[#b9a991]",
                    ].join(" ")}
                    style={
                      index === currentPage
                        ? {
                            background: getReadableTextColor(
                              t.primaryColor,
                              "#f8f2e8",
                            ),
                          }
                        : {}
                    }
                  />
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={currentPage >= pages.length - 1}
                onClick={nextPage}
                className={[
                  "rounded-full",
                  "border-[#cdbda5]",
                  "bg-[#fffdf7]",
                  "shadow-sm",
                  "h-[clamp(29px,2.6vw,36px)]",
                  "w-[clamp(29px,2.6vw,36px)]",
                ].join(" ")}
                aria-label="Next menu page"
              >
                <ChevronRight
                  className={[
                    "h-[clamp(12px,1.2vw,17px)]",
                    "w-[clamp(12px,1.2vw,17px)]",
                  ].join(" ")}
                />
              </Button>
            </div>
          )}

          {/* =================================================
              SWIPE HINT
          ================================================= */}

          {soundEnabled && pages.length > 1 && (
            <p
              className={[
                "text-center text-neutral-500",
                "mt-[clamp(6px,0.7vw,11px)]",
                "text-[clamp(6px,0.6vw,9px)]",
              ].join(" ")}
            >
              ↔ Swipe left or right to turn the menu page
            </p>
          )}
        </div>
      </div>

      {/* =====================================================
          LABEL FILTER + DIET LEGEND
      ===================================================== */}

      {typeMode && (
        <div
          className={[
            "mx-auto max-w-3xl",
            "px-[clamp(10px,1.5vw,16px)]",
            "pt-[clamp(4px,0.6vw,8px)]",
          ].join(" ")}
        >
          <LabelChips
            t={t}
            value={dietFilter}
            onChange={setDietFilter}
            className="justify-center"
          />
        </div>
      )}

      {typeMode === "diet" && (
        <div
          className={[
            "mx-auto max-w-3xl",
            "px-[clamp(10px,1.5vw,16px)]",
            "pb-[clamp(10px,1.4vw,20px)]",
          ].join(" ")}
        >
          <div
            className={[
              "flex flex-wrap items-center justify-center",
              "gap-x-[clamp(8px,1.4vw,15px)]",
              "gap-y-1",
              "text-neutral-500",
              "text-[clamp(6px,0.58vw,9px)]",
            ].join(" ")}
          >
            <span className="flex items-center gap-1">
              <DietSymbol diet="veg" title={productLabel.labels[0]} />
              Indicates {productLabel.labels[0]}
            </span>

            <span className="flex items-center gap-1">
              <DietSymbol diet="nonveg" title={productLabel.labels[1]} />
              Indicates {productLabel.labels[1]}
            </span>
          </div>

          <p
            className={[
              "mt-2 text-center text-neutral-400",
              "text-[clamp(6px,0.55vw,8px)]",
            ].join(" ")}
          >
            *Government taxes as applicable.
          </p>

          <p
            className={[
              "mt-0.5 text-center text-neutral-400",
              "text-[clamp(6px,0.55vw,8px)]",
            ].join(" ")}
          >
            *Please alert your server if you have any food allergies or special
            dietary requirements.
          </p>
        </div>
      )}
    </div>
  );
}
