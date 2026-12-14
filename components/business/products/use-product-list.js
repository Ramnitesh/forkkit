"use client";

import { useMemo, useEffect } from "react";
import { normalizeCode, skuFor } from "./product-codes";

/* Search, filters, paging and the stock figures. */
export function useProductList({
  items,
  selectedCategories,
  salonMode,
  stockFilter,
  barcodeFilter,
  q,
  hasProductBarcode,
  cats,
  PAGE_SIZE,
  page,
  setPage,
  outletId,
  categoryQuery,
  bulkProductIds,
  bulkPickerQuery,
}) {
  /* =========================================================
     FILTER
  ========================================================= */

  const filtered = useMemo(() => {
    let list = items;
    const selected = new Set(selectedCategories);

    if (selected.size > 0) {
      list = list.filter((p) => selected.has(p.categoryId));
    }

    if (!salonMode && stockFilter !== "all") {
      list = list.filter((p) => {
        const tracked = p.stockQty !== null && p.stockQty !== undefined;

        if (!tracked) return false;

        const qty = Number(p.stockQty);

        if (stockFilter === "in") return qty > 0;

        if (stockFilter === "low") return qty > 0 && qty <= 3;

        if (stockFilter === "out") return qty <= 0;

        return true;
      });
    }

    if (barcodeFilter) {
      list = list.filter((p) => Boolean(p.barcode));
    }

    if (q && q.trim()) {
      const s = q.toLowerCase();
      const sn = normalizeCode(q);

      list = list.filter((p) => {
        const barcodeN = hasProductBarcode ? normalizeCode(p.barcode) : "";
        const skuN = normalizeCode(skuFor(p, cats));

        return (
          p.name.toLowerCase().includes(s) ||
          p.description?.toLowerCase().includes(s) ||
          barcodeN.includes(sn) ||
          barcodeN === sn ||
          skuN.includes(sn) ||
          skuN === sn
        );
      });
    }

    return list;
  }, [
    items,
    selectedCategories,
    q,
    stockFilter,
    barcodeFilter,
    cats,
    hasProductBarcode,
    salonMode,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  const safePage = Math.min(page, totalPages);

  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  useEffect(() => {
    setPage(1);
  }, [q, selectedCategories, stockFilter, barcodeFilter, salonMode, outletId]);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  /* =========================================================
     CATEGORY COUNT
  ========================================================= */

  const countFor = (cid) => items.filter((p) => p.categoryId === cid).length;

  const visibleCategories = cats.filter((category) =>
    String(category.name || "")
      .toLowerCase()
      .includes(categoryQuery.trim().toLowerCase()),
  );

  const trackedProducts = items.filter(
    (p) => p.stockQty !== null && p.stockQty !== undefined,
  );

  const inStockProducts = trackedProducts.filter((p) => Number(p.stockQty) > 0);

  const lowStockProducts = trackedProducts.filter(
    (p) => Number(p.stockQty) > 0 && Number(p.stockQty) <= 3,
  );

  const outOfStockProducts = trackedProducts.filter(
    (p) => Number(p.stockQty) <= 0,
  );

  const barcodeProductCount = items.filter((p) => Boolean(p.barcode)).length;

  const bulkProducts = items.filter((p) => bulkProductIds.includes(p.id));

  const bulkPickerProducts = items.filter((p) => {
    if (bulkProductIds.includes(p.id)) return false;
    const term = bulkPickerQuery.trim().toLowerCase();
    if (!term) return true;
    return (
      String(p.name || "")
        .toLowerCase()
        .includes(term) ||
      String(skuFor(p, cats) || "")
        .toLowerCase()
        .includes(term)
    );
  });

  const stockStatus = (p) => {
    if (p.stockQty === null || p.stockQty === undefined) return "untracked";

    const qty = Number(p.stockQty);

    if (qty <= 0) return "out";

    if (qty <= 3) return "low";

    return "in";
  };

  return {
    filtered,
    totalPages,
    safePage,
    pagedItems,
    countFor,
    visibleCategories,
    trackedProducts,
    inStockProducts,
    lowStockProducts,
    outOfStockProducts,
    barcodeProductCount,
    bulkProducts,
    bulkPickerProducts,
  };
}
