"use client";

import { useState } from "react";
import { toast } from "sonner";

export default function useCategoryReorder({ cats, setCats, isFiltering }) {
  const [reorderingId, setReorderingId] = useState(null);

  const moveCategory = async (categoryId, direction) => {
    if (isFiltering || reorderingId) return;

    const index = cats.findIndex((c) => c.id === categoryId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= cats.length) return;

    const previous = cats;
    const next = [...cats];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);

    const order = next.map((c, i) => ({ id: c.id, orderIndex: i + 1 }));
    setCats(next);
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

  return {
    reorderingId,
    moveCategory,
  };
}
