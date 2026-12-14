"use client";

import { toast } from "sonner";
import { useMemo } from "react";
import { normalizeCode, skuFor } from "./product-codes";

/* Stock changes, one at a time or in bulk, and barcode matches. */
export function useStockActions({
  setAdjustingId,
  setItems,
  trackedProducts,
  setBulkDraft,
  setBulkProductIds,
  setBulkPickerOpen,
  setBulkPickerQuery,
  setBulkStockOpen,
  bulkProducts,
  bulkDraft,
  scanInput,
  hasProductBarcode,
  items,
  cats,
}) {
  /* Quickly persist a single stock change without opening the full dialog. */
  const adjustStock = async (product, nextQty) => {
    const qty = Math.max(0, Math.floor(Number(nextQty) || 0));

    const previous = product.stockQty;

    setAdjustingId(product.id);

    setItems((current) =>
      current.map((p) => (p.id === product.id ? { ...p, stockQty: qty } : p)),
    );

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/products/${product.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ stockQty: qty }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to update stock");
      }
    } catch (error) {
      setItems((current) =>
        current.map((p) =>
          p.id === product.id ? { ...p, stockQty: previous } : p,
        ),
      );

      toast.error(error?.message || "Failed to update stock");
    } finally {
      setAdjustingId(null);
    }
  };

  const openBulkStock = () => {
    const draft = {};

    trackedProducts.forEach((p) => {
      draft[p.id] = String(p.stockQty ?? 0);
    });

    setBulkDraft(draft);
    setBulkProductIds(trackedProducts.map((p) => p.id));
    setBulkPickerOpen(false);
    setBulkPickerQuery("");
    setBulkStockOpen(true);
  };

  const addBulkProduct = (product) => {
    setBulkProductIds((ids) =>
      ids.includes(product.id) ? ids : [...ids, product.id],
    );
    setBulkDraft((draft) => ({
      ...draft,
      [product.id]: draft[product.id] ?? String(product.stockQty ?? 0),
    }));
  };

  const removeBulkProduct = (productId) => {
    setBulkProductIds((ids) => ids.filter((id) => id !== productId));
    setBulkDraft((draft) => {
      const next = { ...draft };
      delete next[productId];
      return next;
    });
  };

  const applyBulkStock = async () => {
    const changes = bulkProducts.filter((p) => {
      const current =
        p.stockQty === null || p.stockQty === undefined
          ? ""
          : String(p.stockQty);
      const next = bulkDraft[p.id] ?? "";
      return current !== next;
    });

    if (changes.length === 0) {
      setBulkStockOpen(false);
      return;
    }

    setBulkStockOpen(false);

    for (const p of changes) {
      // eslint-disable-next-line no-await-in-loop
      await adjustStock(p, bulkDraft[p.id]);
    }

    toast.success(
      `Updated stock for ${changes.length} item${changes.length !== 1 ? "s" : ""}`,
    );
  };

  const scanMatch = useMemo(() => {
    const term = scanInput.trim();

    if (!term) return null;

    const tn = normalizeCode(term);
    const tl = term.toLowerCase();

    return (
      (hasProductBarcode &&
        items.find((p) => normalizeCode(p.barcode) === tn)) ||
      (hasProductBarcode &&
        items.find(
          (p) => normalizeCode(p.barcode).includes(tn) && tn.length > 0,
        )) ||
      items.find((p) => normalizeCode(skuFor(p, cats)) === tn) ||
      items.find(
        (p) => normalizeCode(skuFor(p, cats)).includes(tn) && tn.length > 0,
      ) ||
      items.find((p) => String(p.id || "").toLowerCase() === tl) ||
      items.find((p) => p.name.toLowerCase().includes(tl)) ||
      null
    );
  }, [scanInput, items, cats, hasProductBarcode]);

  return {
    adjustStock,
    openBulkStock,
    addBulkProduct,
    removeBulkProduct,
    applyBulkStock,
    scanMatch,
  };
}
