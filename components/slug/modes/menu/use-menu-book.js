"use client";

/* The paged menu: what is on each page, turning pages, and the page-turn sound. */

import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";

/* =========================================================
   PAGE / SWIPE SETTINGS
========================================================= */

const MENU_WHEEL_THRESHOLD = 45;
const MENU_WHEEL_RESET_MS = 280;

export function useMenuBook({ data, q, dietFilter, t }) {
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

  return {
    diaryRef,
    currentPage,
    soundEnabled,
    productLabel,
    typeMode,
    pages,
    unlockAudio,
    scrollToPage,
    nextPage,
    previousPage,
    handleTouchStart,
    handleTouchEnd,
    handleWheel,
    handleDiaryScroll,
  };
}
