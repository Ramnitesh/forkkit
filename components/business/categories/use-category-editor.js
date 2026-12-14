"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  ensureVariantIds,
  MAX_VARIANT_GROUPS,
  sanitizeVariantDefinitions,
} from "@/lib/catalog/variant-combinations";
import { categoryLimitForTenant, emptyCategory } from "@/components/business/categories/constants";

export default function useCategoryEditor({
  isService,
  labels,
  router,
  cats,
  tenant,
  isFreePlan,
  catalogUpgradeHref,
  load,
}) {
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [f, setF] = useState(emptyCategory);

  /* =========================================================
     OPEN NEW CATEGORY
  ========================================================= */

  const openNew = () => {
    if (isFreePlan && cats.length >= categoryLimitForTenant(tenant)) {
      toast.error(labels.limitTitle, {
        description: `${labels.limitDescription} ` + labels.limitUpgrade,
      });

      router.push(catalogUpgradeHref);

      return;
    }

    setEditing(null);

    setF({
      name: "",
      icon: isService ? "💇" : "🍽️",
      customVariants: [],
      customAddons: [],
      customFlags: {},
    });

    setOpen(true);
  };

  /* =========================================================
     OPEN EDIT
  ========================================================= */

  const openEdit = (c) => {
    setEditing(c);

    setF({
      name: c.name || "",

      icon: c.icon || (isService ? "💇" : "🍽️"),

      customVariants: ensureVariantIds(c.customVariants).map((variant) => ({
        ...variant,
        options: variant.options.map((option) => ({ ...option })),
      })),

      customAddons: (c.customAddons || []).map((a) => ({
        name: a.name || "",
      })),

      customFlags: c.customFlags || {},
    });

    setOpen(true);
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const save = async () => {
    if (saving) return;

    if (!f.name.trim()) {
      toast.error(
        isService
          ? "Service category name is required"
          : "Category name is required",
      );

      return;
    }

    /*
     * Only block NEW category creation.
     * Editing existing categories is always allowed.
     */
    if (
      !editing &&
      isFreePlan &&
      cats.length >= categoryLimitForTenant(tenant)
    ) {
      toast.error(labels.limitTitle, {
        description: `${labels.limitDescription} ` + labels.limitUpgrade,
      });

      setOpen(false);

      router.push(catalogUpgradeHref);

      return;
    }

    /* =====================================================
       CLEAN VARIANTS
    ===================================================== */

    const customVariants = sanitizeVariantDefinitions(f.customVariants);

    if (customVariants.length > MAX_VARIANT_GROUPS) {
      toast.error(`Use no more than ${MAX_VARIANT_GROUPS} variant groups.`);
      return;
    }

    /* =====================================================
       CLEAN ADDONS
    ===================================================== */

    const customAddons = (f.customAddons || [])
      .map((a) => ({
        name: a.name?.trim(),
      }))
      .filter((a) => a.name);

    /* =====================================================
       CLEAN FLAGS
    ===================================================== */

    const cleanFlags = {
      ...(f.customFlags || {}),
    };

    /*
     * Diet is product-level.
     */
    delete cleanFlags.diet;

    const token = localStorage.getItem("indocia-token");

    setSaving(true);

    const url = editing
      ? `/api/business/categories/${editing.id}`
      : "/api/business/categories";

    const method = editing ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,

        headers: {
          "Content-Type": "application/json",

          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          name: f.name.trim(),

          icon: f.icon || (isService ? "💇" : "🍽️"),

          customVariants,

          customAddons,

          customFlags: cleanFlags,
        }),
      });

      const data = await res.json();

      /* =====================================================
         SERVER-SIDE LIMIT
      ===================================================== */

      if (!res.ok) {
        if (
          res.status === 403 &&
          (data?.error === "CATEGORY_LIMIT_REACHED" ||
            data?.code === "CATEGORY_LIMIT_REACHED")
        ) {
          toast.error(labels.limitTitle, {
            description:
              data?.message ||
              `${labels.limitDescription} ${labels.limitUpgrade}`,
          });

          setOpen(false);

          router.push(catalogUpgradeHref);

          return;
        }

        return toast.error(
          data?.error || data?.message || "Failed to save category",
        );
      }

      toast.success(
        editing ? labels.productUpdateSuccess : labels.productSaveSuccess,
      );

      setOpen(false);

      await load();
    } catch (error) {
      console.error("Category save error:", error);

      toast.error(error?.message || "Failed to save category");
    } finally {
      setSaving(false);
    }
  };

  return {
    saving,
    open,
    setOpen,
    editing,
    f,
    setF,
    openNew,
    openEdit,
    save,
  };
}
