"use client";

import { useState } from "react";
import { toast } from "sonner";

export default function useCategoryDelete({ isService, labels, products, load }) {
  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    category: null,
  });

  /* =========================================================
     DELETE CATEGORY
  ========================================================= */

  const handleConfirmDeleteCategory = async () => {
    const c = confirmDelete.category;

    if (!c) return;

    setConfirmDelete({
      open: false,
      category: null,
    });

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/categories/${c.id}`, {
        method: "DELETE",

        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (!res.ok) {
        return toast.error(data?.error || "Delete failed");
      }

      toast.success(isService ? "Service category deleted" : "Category deleted");

      await load();
    } catch (error) {
      console.error("Category delete error:", error);

      toast.error(error?.message || "Delete failed");
    }
  };

  /* =========================================================
     DELETE
  ========================================================= */

  const del = async (c) => {
    const count = products.filter((p) => p.categoryId === c.id).length;

    if (count > 0) {
      return toast.error(
        `"${c.name}" has ${count} ${
          isService ? "service(s)" : "product(s)"
        }. ${labels.deleteDescription}`,
      );
    }

    setConfirmDelete({
      open: true,
      category: c,
    });
  };

  return {
    confirmDelete,
    setConfirmDelete,
    handleConfirmDeleteCategory,
    del,
  };
}
