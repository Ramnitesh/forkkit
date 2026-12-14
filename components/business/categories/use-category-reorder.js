"use client";

import { useState } from "react";
import { toast } from "sonner";
import { moveItem } from "@/lib/core/move-item";
import { useDragSort } from "@/hooks/use-drag-sort";

export default function useCategoryReorder({ cats, setCats, isFiltering }) {
  const [reorderingId, setReorderingId] = useState(null);

  const canReorder = !isFiltering && reorderingId === null;

  const saveOrder = async (next, previous, categoryId) => {
    const order = next.map((c, i) => ({ id: c.id, orderIndex: i + 1 }));
    setReorderingId(categoryId);

    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch("/api/business/categories/reorder", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ order }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(data?.error || data?.message || "Failed to reorder");
      toast.success("Category order updated");
    } catch (error) {
      console.error("Category reorder error:", error);
      setCats(previous);
      toast.error(error?.message || "Failed to reorder categories");
    } finally {
      setReorderingId(null);
    }
  };

  /* One step at a time, from the card's menu. */
  const moveCategory = (categoryId, direction) => {
    if (!canReorder) return;

    const index = cats.findIndex((c) => c.id === categoryId);
    const next = moveItem(cats, index, index + direction);
    if (next === cats) return;

    setCats(next);
    saveOrder(next, cats, categoryId);
  };

  const sort = useDragSort({
    group: "categories",
    items: cats,
    getId: (c) => c.id,
    onChange: setCats,
    onCommit: (next, previous) => saveOrder(next, previous, "drag"),
    disabled: !canReorder,
  });

  return {
    reorderingId,
    moveCategory,
    sort,
  };
}
