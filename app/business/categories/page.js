"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import ConfirmDialog from "@/components/ui/confirm-dialog";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Plus,
  Edit,
  Trash2,
  FolderTree,
  Package,
  Scissors,
  X,
  Sparkles,
  Loader2,
  Crown,
  ArrowUpRight,
} from "lucide-react";

import { toast } from "sonner";

import {
  featureUpgradeHref,
  nextCatalogFeatureKey,
} from "@/lib/feature-upgrade";

/* =========================================================
   CONSTANTS
========================================================= */

/* Category limit for tenants without an active catalog entitlement. */
const FREE_CATEGORY_LIMIT = 3;

/* =========================================================
   CATEGORY LIMIT

   The server resolves the catalog tier from active features
   (catalog250 → unlimited categories, unlimitedCatalog → unlimited)
   and sends it as `catalogEntitlement`. A `null` categoryLimit means
   unlimited; a missing entitlement means the free tier.
========================================================= */

function categoryLimitForTenant(tenant) {
  const entitlement = tenant?.catalogEntitlement;

  if (!entitlement) return FREE_CATEGORY_LIMIT;

  const limit = entitlement.categoryLimit;

  return limit === null || limit === undefined ? Infinity : limit;
}

/*
 * Common icons for both food businesses and salons.
 */
const COMMON_ICONS = [
  "🎂",
  "🥐",
  "🍞",
  "🍪",
  "☕",
  "🍳",
  "🥪",
  "🧋",

  "💇",
  "💆",
  "💅",
  "✂️",
  "🪮",
  "🧖",
  "💄",
  "👰",
  "💍",
  "✨",
  "❤️",
  "🌸",
  "🌷",
  "🌹",
  "🪷",
  "💐",

  "🎁",
  "🎓",
  "🍛",
  "🍝",
  "🍽️",
  "🍕",
  "🍢",
  "🥤",
  "🌯",
  "🥗",
  "🍔",
  "🌮",
];

const COMMON_SALON_ICONS = [
  "💇",
  "💆",
  "💅",
  "✂️",
  "🪮",
  "🧖",
  "💄",
  "👰",
  "💍",
  "✨",
  "❤️",
  "🌸",
  "🌷",
  "🌹",
  "🪷",
  "💐",
  "👩",
  "👨",
  "🧴",
  "🧖‍♀️",
  "🧖‍♂️",
  "⭐",
];

const RESTAURANT_FLAG_DEFS = [
  {
    key: "hasExpiryDate",
    label: "Expiry-dated products",
    hint: "Show manufacturing and expiry dates when adding products in this category",
  },
  {
    key: "allowCakeMessage",
    label: "Custom message",
    hint: "Let customers add a personal message (e.g. on a cake or card)",
  },
];

const SALON_FLAG_DEFS = [
  {
    key: "allowCustomerNote",
    label: "Customer note",
    hint: "Let customers add a note or special request while booking",
  },
];

const emptyCategory = {
  name: "",
  icon: "🍽️",
  customVariants: [],
  customAddons: [],
  customFlags: {},
};

/* =========================================================
   COMPONENT
========================================================= */

export default function BusinessCategories() {
  const router = useRouter();

  const [cats, setCats] = useState([]);
  const [products, setProducts] = useState([]);

  const [subscription, setSubscription] = useState(null);
  const [tenant, setTenant] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [f, setF] = useState(emptyCategory);

  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    category: null,
  });

  /* =========================================================
     TEMPLATE
  ========================================================= */

  const storageIndociaTenant = localStorage.getItem("indocia-tenant");
  const parseTenant = storageIndociaTenant
    ? JSON.parse(storageIndociaTenant)
    : null;
  const isSalon = parseTenant?.template === "salon";

  const categoryIconList = isSalon ? COMMON_SALON_ICONS : COMMON_ICONS;

  const flagDefs = isSalon ? SALON_FLAG_DEFS : RESTAURANT_FLAG_DEFS;

  /* =========================================================
     DYNAMIC LABELS
  ========================================================= */

  const labels = isSalon
    ? {
        pageTitle: "Categories",

        pageDescription:
          "Group your services and define shared options for each service category",

        newButton: "New category",

        createFirst: "Create first service category",

        noCategories: "No service categories yet",

        noCategoriesDescription:
          "Create categories such as Hair, Facial, Nails, Spa, Bridal, or Hair Care.",

        countSingular: "service",

        countPlural: "services",

        productsButton: "Services",

        addProductButton: "Add service",

        deleteDescription: "service(s). Delete or move them first.",

        customizationTitle: "Service options",

        customizationDescription:
          "These options will be pre-filled when you add a new service to this category. You can still customize each service individually.",

        variantsLabel: "Service options",

        variantsDescription: "Examples: Duration, Style, Package, Hair Length",

        variantNamePlaceholder: "Option name (e.g. Duration, Style)",

        variantOptionPlaceholder: "Option value (e.g. 30 min, 60 min)",

        noVariants:
          "No service options - services in this category will not offer choices.",

        addonsLabel: "Extras",

        addonButton: "Add extra",

        addonPlaceholder: "Extra name (e.g. Hair Wash, Serum, Head Massage)",

        noAddons:
          "No extras - services in this category won't have additional options.",

        namePlaceholder: "e.g. Hair, Facial, Nails, Spa",

        iconDefault: "💇",

        dialogNew: "New service category",

        dialogEdit: "Edit service category",

        saveNew: "Add service category",

        saveEdit: "Save changes",

        deleteTitle: "Delete service category?",

        deleteMessage:
          "Are you sure you want to delete this service category? This action cannot be undone.",

        productLoadError: "Failed to load services",

        productSaveSuccess: "Service category added",

        productUpdateSuccess: "Service category updated",

        limitTitle: "Service category limit reached",

        limitDescription:
          "You have used all of the service categories included in your plan.",

        limitUpgrade:
          "Enable a catalog feature to create more service categories.",
      }
    : {
        pageTitle: "Categories",

        pageDescription:
          "Group your menu and define which options products in each category will offer",

        newButton: "New category",

        createFirst: "Create first category",

        noCategories: "No categories yet",

        noCategoriesDescription:
          "Categories group products and define shared customization options.",

        countSingular: "product",

        countPlural: "products",

        productsButton: "Products",

        addProductButton: "Add product",

        deleteDescription: "product(s). Delete or move them first.",

        customizationTitle: "Product customization template",

        customizationDescription:
          "These options will be pre-filled when you add a new product to this category. You can still tweak per product.",

        variantsLabel: "Variants (size, style, etc.)",

        variantsDescription: "",

        variantNamePlaceholder: "Variant name (e.g. Size, Duration)",

        variantOptionPlaceholder: "Option label (e.g. 1 kg)",

        noVariants:
          "No variants - products in this category will not offer size/style choices.",

        addonsLabel: "Add-ons",

        addonButton: "Add-on",

        addonPlaceholder: "Add-on name (e.g. Candles, Extra shot)",

        noAddons: "No add-ons - products in this category won't have extras.",

        namePlaceholder: "e.g. Cakes, Bouquets, Meeting Rooms",

        iconDefault: "🍽️",

        dialogNew: "New category",

        dialogEdit: "Edit category",

        saveNew: "Add category",

        saveEdit: "Save changes",

        deleteTitle: "Delete category?",

        deleteMessage:
          "Are you sure you want to delete this category? This action cannot be undone.",

        productLoadError: "Failed to load products",

        productSaveSuccess: "Category added",

        productUpdateSuccess: "Category updated",

        limitTitle: "Category limit reached",

        limitDescription:
          "You have used all of the categories included in your plan.",

        limitUpgrade:
          "Enable a catalog feature to create more categories.",
      };

  /* =========================================================
     LOAD DATA
  ========================================================= */

  const load = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        router.push("/business/login");
        return;
      }

      const [categoryResponse, productResponse, meResponse] = await Promise.all([
        fetch("/api/business/categories", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),

        fetch("/api/business/products", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),

        fetch("/api/business/me", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),
      ]);

      const categoryData = await categoryResponse.json();

      const productData = await productResponse.json();

      let meData = {};

      try {
        meData = await meResponse.json();
      } catch {
        meData = {};
      }

      if (!categoryResponse.ok) {
        throw new Error(categoryData?.error || "Failed to load categories");
      }

      if (!productResponse.ok) {
        throw new Error(productData?.error || labels.productLoadError);
      }

      setCats(categoryData.categories || []);

      setProducts(productData.products || []);

      /*
       * The catalog entitlement (free vs catalog250/unlimited) is resolved
       * server-side from active features and delivered by /business/me. The
       * plan/subscription layer that used to answer this was removed in the
       * feature-entitlements migration.
       */
      const meTenant = meData?.tenant || meData?.business || null;

      const entitlement = meTenant?.catalogEntitlement || null;

      const detectedTenant =
        categoryData?.tenant ||
        productData?.tenant ||
        meTenant ||
        null;

      setTenant(
        detectedTenant && entitlement && !detectedTenant.catalogEntitlement
          ? { ...detectedTenant, catalogEntitlement: entitlement }
          : detectedTenant,
      );

      setSubscription({
        catalogEntitlement: entitlement,
        storefrontPro: entitlement ? entitlement.tier !== "free" : undefined,
      });
    } catch (error) {
      console.error("Failed to load categories:", error);

      toast.error(error?.message || "Failed to load categories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  /* =========================================================
     SUBSCRIPTION / LIMIT
  ========================================================= */

  /*
   * Paid-vs-free comes from the server-derived catalog entitlement.
   * Falls back to the legacy storefrontPro flag for backward compat.
   */
  const catalogEntitlement = subscription?.catalogEntitlement;
  const isFreePlan =
    catalogEntitlement && catalogEntitlement.tier === "free"
      ? true
      : !(subscription?.storefrontPro === true);

  const hasReachedCategoryLimit =
    isFreePlan && cats.length >= categoryLimitForTenant(tenant);

  const catalogUpgradeHref = featureUpgradeHref(
    nextCatalogFeatureKey(catalogEntitlement?.featureKey),
  );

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
      icon: isSalon ? "💇" : "🍽️",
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

      icon: c.icon || (isSalon ? "💇" : "🍽️"),

      customVariants: (c.customVariants || []).map((v) => ({
        name: v.name || "",

        options: (v.options || []).map((o) => ({
          label: o.label || "",
        })),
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
        isSalon
          ? "Service category name is required"
          : "Category name is required",
      );

      return;
    }

    /*
   * Only block NEW category creation.
   * Editing existing categories is always allowed.
   */
   if (!editing && isFreePlan && cats.length >= categoryLimitForTenant(tenant)) {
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

    const customVariants = (f.customVariants || [])
      .map((v) => ({
        name: v.name?.trim(),

        options: (v.options || [])
          .map((o) => ({
            label: o.label?.trim(),
          }))
          .filter((o) => o.label),
      }))
      .filter((v) => v.name && v.options.length);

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

          icon: f.icon || (isSalon ? "💇" : "🍽️"),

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

      toast.success(isSalon ? "Service category deleted" : "Category deleted");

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
          isSalon ? "service(s)" : "product(s)"
        }. ${labels.deleteDescription}`,
      );
    }

    setConfirmDelete({
      open: true,
      category: c,
    });
  };

  /* =========================================================
     PRODUCT / SERVICE COUNT
  ========================================================= */

  const countFor = (cid) => products.filter((p) => p.categoryId === cid).length;

  /* =========================================================
     VARIANT HELPERS
  ========================================================= */

  const addVariant = () => {
    /*
     * Keep the existing behavior:
     * only one variant group per category.
     */
    if ((f.customVariants || []).length > 0) {
      return;
    }

    setF({
      ...f,

      customVariants: [
        ...(f.customVariants || []),

        {
          name: "",
          options: [
            {
              label: "",
            },
          ],
        },
      ],
    });
  };

  const removeVariant = (i) => {
    setF({
      ...f,

      customVariants: f.customVariants.filter((_, idx) => idx !== i),
    });
  };

  const updateVariant = (i, patch) => {
    setF({
      ...f,

      customVariants: f.customVariants.map((v, idx) =>
        idx === i
          ? {
              ...v,
              ...patch,
            }
          : v,
      ),
    });
  };

  const addOption = (vi) => {
    updateVariant(vi, {
      options: [
        ...f.customVariants[vi].options,

        {
          label: "",
        },
      ],
    });
  };

  const removeOption = (vi, oi) => {
    updateVariant(vi, {
      options: f.customVariants[vi].options.filter((_, idx) => idx !== oi),
    });
  };

  const updateOption = (vi, oi, patch) => {
    updateVariant(vi, {
      options: f.customVariants[vi].options.map((o, idx) =>
        idx === oi
          ? {
              ...o,
              ...patch,
            }
          : o,
      ),
    });
  };

  /* =========================================================
     ADDON HELPERS
  ========================================================= */

  const addAddon = () =>
    setF({
      ...f,

      customAddons: [
        ...(f.customAddons || []),

        {
          name: "",
        },
      ],
    });

  const removeAddon = (i) =>
    setF({
      ...f,

      customAddons: f.customAddons.filter((_, idx) => idx !== i),
    });

  const updateAddon = (i, patch) =>
    setF({
      ...f,

      customAddons: f.customAddons.map((a, idx) =>
        idx === i
          ? {
              ...a,
              ...patch,
            }
          : a,
      ),
    });

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div>
      {/* =====================================================
          DELETE CONFIRMATION
      ====================================================== */}

      <ConfirmDialog
        open={confirmDelete.open}
        title={labels.deleteTitle}
        message={
          <>
            {isSalon
              ? `Are you sure you want to delete this service category? `
              : `Are you sure you want to delete `}
            {isSalon ? (
              <>This action cannot be undone.</>
            ) : (
              <>
                <span className="font-semibold text-red-600">
                  "{confirmDelete.category?.name}"
                </span>
                ? This action cannot be undone.
              </>
            )}
          </>
        }
        confirmText="Delete"
        cancelText="Cancel"
        onCancel={() =>
          setConfirmDelete({
            open: false,
            category: null,
          })
        }
        onConfirm={handleConfirmDeleteCategory}
      />

      {/* =====================================================
          HEADER
      ====================================================== */}

      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {isSalon && (
            <div className="mt-1 hidden h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary sm:flex">
              <Scissors className="h-5 w-5" />
            </div>
          )}

          <div>
            <p className="text-sm text-muted-foreground">
              {labels.pageDescription}
            </p>
          </div>
        </div>

        <Button onClick={openNew}>
          <Plus className="mr-2 h-4 w-4" />
          {labels.newButton}
        </Button>
      </div>

      {/* =====================================================
          CATALOG LIMIT NOTICE
      ====================================================== */}

      {!loading && isFreePlan && hasReachedCategoryLimit && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/5 via-white to-primary/5">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <Crown className="h-5 w-5 text-primary" />
              </div>

              <div>
                <p className="font-semibold text-orange-950">
                  {labels.limitTitle}
                </p>

                <p className="mt-1 text-sm text-orange-800">
                  {labels.limitDescription}
                </p>

                <p className="mt-1 text-xs text-primary">
                  {labels.limitUpgrade}
                </p>
              </div>
            </div>

            <Button
              onClick={() => router.push(catalogUpgradeHref)}
              className="shrink-0 bg-primary text-white hover:bg-orange-700"
            >
              Browse catalog features
              <ArrowUpRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* =====================================================
          CONTENT
      ====================================================== */}

      {loading ? (
        <Card className="p-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin" />
          Loading...
        </Card>
      ) : cats.length === 0 ? (
        <Card className="p-10 text-center">
          {isSalon ? (
            <Scissors className="mx-auto h-12 w-12 text-neutral-300" />
          ) : (
            <FolderTree className="mx-auto h-12 w-12 text-neutral-300" />
          )}

          <div className="mt-3 font-medium">{labels.noCategories}</div>

          <p className="mt-1 text-sm text-muted-foreground">
            {labels.noCategoriesDescription}
          </p>

          <Button onClick={openNew} className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
            <Plus className="mr-2 h-4 w-4" />
            {labels.createFirst}
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cats.map((c) => {
            const count = countFor(c.id);

            const hasTemplate =
              (c.customVariants?.length || 0) +
                (c.customAddons?.length || 0) +
                Object.values(c.customFlags || {}).filter(Boolean).length >
              0;

            return (
              <div
                key={c.id}
                className="animate-in fade-in slide-in-from-bottom-2 duration-300"
              >
                <Card className="group p-5 transition hover:shadow-md">
                  {/* =================================================
                      CATEGORY HEADER
                  ================================================= */}

                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl text-2xl ${ isSalon ? "bg-pink-50" : "bg-neutral-100" }`}
                      >
                        {c.icon || (isSalon ? "💇" : "🍽️")}
                      </div>

                      <div>
                        <div className="font-bold">{c.name}</div>

                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          {isSalon ? (
                            <Scissors className="h-3 w-3" />
                          ) : (
                            <Package className="h-3 w-3" />
                          )}
                          {count}{" "}
                          {count === 1
                            ? labels.countSingular
                            : labels.countPlural}
                        </div>
                      </div>
                    </div>

                    {/* ACTIONS */}

                    <div className="flex gap-1 opacity-70 transition group-hover:opacity-100">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openEdit(c)}
                      >
                        <Edit className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => del(c)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </div>
                  </div>

                  {/* =================================================
                      CUSTOMIZATION BADGES
                  ================================================= */}

                  {hasTemplate && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {c.customVariants?.map((v, i) => (
                        <span
                          key={"v" + i}
                          className={`rounded-full px-2 py-0.5 text-[10px] ${ isSalon ? "bg-purple-50 text-primary" : "bg-blue-50 text-blue-700" }`}
                        >
                          {v.name}: {v.options?.length || 0} options
                        </span>
                      ))}

                      {c.customAddons?.length > 0 && (
                        <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[10px] text-pink-700">
                          {c.customAddons.length} {isSalon ? "extra" : "add-on"}
                          {c.customAddons.length !== 1 ? "s" : ""}
                        </span>
                      )}

                      {isSalon && c.customFlags?.allowCustomerNote && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                          Customer note
                        </span>
                      )}

                      {!isSalon && c.customFlags?.allowCakeMessage && (
                        <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[10px] text-pink-700">
                          Custom message
                        </span>
                      )}
                    </div>
                  )}

                  {/* =================================================
                      CATEGORY ACTIONS
                  ================================================= */}

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <Link
                      href={`/business/products?category=${c.id}`}
                      className="flex-1"
                    >
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                      >
                        {isSalon ? (
                          <Scissors className="mr-1.5 h-3 w-3" />
                        ) : (
                          <Package className="mr-1.5 h-3 w-3" />
                        )}

                        {labels.productsButton}
                      </Button>
                    </Link>

                    <Link
                      href={`/business/products?new=1&category=${c.id}`}
                      className="flex-1"
                    >
                      <Button size="sm" className="h-8 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
                        <Plus className="mr-1.5 h-3 w-3" />

                        {labels.addProductButton}
                      </Button>
                    </Link>
                  </div>
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================
          CATEGORY DIALOG
      ====================================================== */}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {isSalon && <Scissors className="h-4 w-4 text-purple-500" />}

              {editing ? labels.dialogEdit : labels.dialogNew}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5">
            {/* =================================================
                BASICS
            ================================================== */}

            <div className="grid grid-cols-[1fr,auto] gap-3">
              <div>
                <Label>{isSalon ? "Service category name *" : "Name *"}</Label>

                <Input
                  placeholder={labels.namePlaceholder}
                  value={f.name}
                  onChange={(e) =>
                    setF({
                      ...f,
                      name: e.target.value,
                    })
                  }
                  autoFocus
                  maxLength={50}
                />
              </div>

              <div>
                <Label>Icon</Label>

                <Input
                  value={f.icon}
                  onChange={(e) =>
                    setF({
                      ...f,
                      icon: e.target.value,
                    })
                  }
                  className="w-20 text-center text-lg"
                  maxLength={4}
                />
              </div>
            </div>

            {/* =================================================
                ICONS
            ================================================== */}

            <div className="flex flex-wrap gap-1">
              {categoryIconList.map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() =>
                    setF({
                      ...f,
                      icon: i,
                    })
                  }
                  className={`h-8 w-8 rounded-lg text-lg hover:bg-neutral-100 ${ f.icon === i ? "bg-primary text-primary-foreground hover:bg-primary/90" : "" }`}
                >
                  {i}
                </button>
              ))}
            </div>

            {/* =================================================
                CUSTOMIZATION TEMPLATE
            ================================================== */}

            <div className="rounded-xl border bg-gradient-to-br from-amber-50/50 to-rose-50/30 p-4">
              <div className="mb-1 flex items-center gap-2">
                {isSalon ? (
                  <Sparkles className="h-4 w-4 text-purple-500" />
                ) : (
                  <Sparkles className="h-4 w-4 text-primary" />
                )}

                <div className="text-sm font-semibold">
                  {labels.customizationTitle}
                </div>
              </div>

              <p className="mb-4 text-xs text-muted-foreground">
                {labels.customizationDescription}
              </p>

              {/* =================================================
                  BOOLEAN FLAGS
              ================================================== */}

              <div className="mb-5 space-y-2">
                {flagDefs.map((fd) => (
                  <label
                    key={fd.key}
                    className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-white"
                  >
                    <Switch
                      checked={!!f.customFlags?.[fd.key]}
                      onCheckedChange={(v) =>
                        setF({
                          ...f,

                          customFlags: {
                            ...(f.customFlags || {}),
                            [fd.key]: v,
                          },
                        })
                      }
                    />

                    <div>
                      <div className="text-sm font-medium">{fd.label}</div>

                      <div className="text-xs text-muted-foreground">
                        {fd.hint}
                      </div>
                    </div>
                  </label>
                ))}
              </div>

              {/* =================================================
                  VARIANTS / SERVICE OPTIONS
              ================================================== */}

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <Label className="text-sm">{labels.variantsLabel}</Label>

                    {isSalon && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {labels.variantsDescription ||
                          "Examples: Duration, Style, Package, Hair Length"}
                      </p>
                    )}
                  </div>

                  {(f.customVariants || []).length === 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={addVariant}
                      className="h-7 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    >
                      <Plus className="mr-1 h-3 w-3" />

                      {isSalon ? "Add option" : "Add variant"}
                    </Button>
                  )}
                </div>

                <div className="space-y-3">
                  {(f.customVariants || []).map((v, vi) => (
                    <Card key={vi} className="bg-white p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <Input
                          placeholder={labels.variantNamePlaceholder}
                          value={v.name}
                          maxLength={30}
                          onChange={(e) =>
                            updateVariant(vi, {
                              name: e.target.value,
                            })
                          }
                          className="h-8 flex-1 text-sm"
                        />

                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => removeVariant(vi)}
                          className="h-8 w-8"
                        >
                          <X className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </div>

                      <div className="space-y-1.5 border-l-2 border-neutral-100 pl-2">
                        {v.options.map((o, oi) => (
                          <div key={oi} className="flex items-center gap-2">
                            <Input
                              placeholder={labels.variantOptionPlaceholder}
                              value={o.label}
                              maxLength={30}
                              onChange={(e) =>
                                updateOption(vi, oi, {
                                  label: e.target.value,
                                })
                              }
                              className="h-8 flex-1 text-sm"
                            />

                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => removeOption(vi, oi)}
                              className="h-7 w-7"
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => addOption(vi)}
                          className="h-6 text-xs"
                        >
                          <Plus className="mr-1 h-3 w-3" />
                          Add option
                        </Button>
                      </div>
                    </Card>
                  ))}

                  {(f.customVariants || []).length === 0 && (
                    <p className="text-xs italic text-muted-foreground">
                      {labels.noVariants}
                    </p>
                  )}
                </div>
              </div>

              {/* =================================================
                  ADDONS / EXTRAS
              ================================================== */}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <Label className="text-sm">{labels.addonsLabel}</Label>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={addAddon}
                    className="h-7 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    <Plus className="mr-1 h-3 w-3" />

                    {labels.addonButton}
                  </Button>
                </div>

                <div className="space-y-1.5">
                  {(f.customAddons || []).map((a, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        placeholder={labels.addonPlaceholder}
                        value={a.name}
                        maxLength={30}
                        onChange={(e) =>
                          updateAddon(i, {
                            name: e.target.value,
                          })
                        }
                        className="h-8 flex-1 text-sm"
                      />

                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => removeAddon(i)}
                        className="h-7 w-7"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}

                  {(f.customAddons || []).length === 0 && (
                    <p className="text-xs italic text-muted-foreground">
                      {labels.noAddons}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* =================================================
                SAVE
            ================================================== */}

            <Button onClick={save} disabled={saving} className="h-11 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : editing ? (
                labels.saveEdit
              ) : (
                labels.saveNew
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
