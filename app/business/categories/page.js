"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
  X,
  Sparkles,
  Loader2,
  Crown,
  ArrowUpRight,
} from "lucide-react";

import { toast } from "sonner";

/* =========================================================
   CONSTANTS
========================================================= */

const FREE_CATEGORY_LIMIT = 3;

const COMMON_ICONS = [
  "🎂",
  "🥐",
  "🍞",
  "🍪",
  "☕",
  "🍳",
  "🥪",
  "🧋",
  "💐",
  "🌷",
  "🌹",
  "🪴",
  "🎁",
  "🎓",
  "✨",
  "🍛",
  "🍝",
  "🍽️",
  "🍕",
  "🍢",
  "🍰",
  "💻",
  "🪑",
  "🏢",
  "🎫",
  "🥤",
  "🌯",
  "🥗",
  "🍔",
  "🌮",
  "🥟",
  "🥩",
  "🍤",
  "🍣",
];

const FLAG_DEFS = [
  {
    key: "allowCakeMessage",
    label: "Custom message",
    hint: "Let customers add a personal message (e.g. on a cake or card)",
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

      const [categoryResponse, productResponse, subscriptionResponse] =
        await Promise.all([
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

          fetch("/api/business/subscription", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        ]);

      const categoryData = await categoryResponse.json();
      const productData = await productResponse.json();

      let subscriptionData = {};

      try {
        subscriptionData = await subscriptionResponse.json();
      } catch {
        subscriptionData = {};
      }

      if (!categoryResponse.ok) {
        throw new Error(categoryData?.error || "Failed to load categories");
      }

      if (!productResponse.ok) {
        throw new Error(productData?.error || "Failed to load products");
      }

      setCats(categoryData.categories || []);
      setProducts(productData.products || []);

      /*
       * Expected response:
       *
       * {
       *   subscription: {
       *     planSlug: "free"
       *   }
       * }
       *
       * Some APIs may return the subscription directly,
       * so support both formats.
       */

      setSubscription(
        subscriptionData?.subscription || subscriptionData || null,
      );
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
   * IMPORTANT:
   *
   * The category restriction applies ONLY to the Free plan.
   *
   * Free:
   *   Maximum 3 categories
   *
   * Basic:
   *   No category restriction here
   *
   * Pro:
   *   No category restriction here
   */

  const planPrice = Number(
    subscription?.planPrice ??
      subscription?.price ??
      subscription?.plan?.price ??
      0,
  );

  const isFreePlan = planPrice === 0;

  const hasReachedCategoryLimit =
    isFreePlan && cats.length >= FREE_CATEGORY_LIMIT;

  /* =========================================================
     OPEN NEW CATEGORY
  ========================================================= */

  const openNew = () => {
    if (isFreePlan && cats.length >= FREE_CATEGORY_LIMIT) {
      toast.error("Free plan category limit reached", {
        description:
          "The Free plan includes up to 3 categories. Upgrade your plan to add more.",
      });

      router.push("/business/subscription");

      return;
    }

    setEditing(null);

    setF({
      name: "",
      icon: "🍽️",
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
      icon: c.icon || "🍽️",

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
      toast.error("Category name is required");
      return;
    }

    // Only block NEW category creation.
    // Editing existing categories is allowed.
    if (!editing && isFreePlan && cats.length >= FREE_CATEGORY_LIMIT) {
      toast.error("Free plan category limit reached", {
        description:
          "The Free plan includes up to 3 categories. Upgrade your plan to add more.",
      });

      setOpen(false);
      router.push("/business/subscription");

      return;
    }

    /*
     * IMPORTANT:
     *
     * Only block creation of NEW categories.
     *
     * Editing an existing category is always allowed.
     */

    if (!editing && isFreePlan && cats.length >= FREE_CATEGORY_LIMIT) {
      toast.error("Free plan category limit reached", {
        description:
          "The Free plan includes up to 3 categories. Upgrade your plan to add more.",
      });

      setOpen(false);

      router.push("/business/subscription");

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
     * Diet is a product-level property,
     * not a category flag.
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

          icon: f.icon || "🍽️",

          customVariants,

          customAddons,

          customFlags: cleanFlags,
        }),
      });

      const data = await res.json();

      /* =====================================================
         SERVER-SIDE LIMIT RESPONSE
      ===================================================== */

      if (!res.ok) {
        /*
         * The API should return 403 when the Free plan
         * has reached its category limit.
         */

        if (
          res.status === 403 &&
          (data?.error === "CATEGORY_LIMIT_REACHED" ||
            data?.code === "CATEGORY_LIMIT_REACHED")
        ) {
          toast.error("Free plan category limit reached", {
            description:
              data?.message ||
              "The Free plan includes up to 3 categories. Upgrade your plan to add more.",
          });

          setOpen(false);

          router.push("/business/subscription");

          return;
        }

        return toast.error(
          data?.error || data?.message || "Failed to save category",
        );
      }

      toast.success(editing ? "Category updated" : "Category added");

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

      toast.success("Category deleted");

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
        `"${c.name}" has ${count} product(s). Delete or move them first.`,
      );
    }

    setConfirmDelete({
      open: true,
      category: c,
    });
  };

  /* =========================================================
     PRODUCT COUNT
  ========================================================= */

  const countFor = (cid) => products.filter((p) => p.categoryId === cid).length;

  /* =========================================================
     VARIANT HELPERS
  ========================================================= */

  const addVariant = () => {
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
      ===================================================== */}

      <ConfirmDialog
        open={confirmDelete.open}
        title="Delete category?"
        message={
          <>
            Are you sure you want to delete{" "}
            <span className="font-semibold text-red-600">
              "{confirmDelete.category?.name}"
            </span>
            ? This action cannot be undone.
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
      ===================================================== */}

      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Categories</h1>

          <p className="text-sm text-muted-foreground">
            Group your menu and define which options products in each category
            will offer
          </p>
        </div>

        <Button onClick={openNew}>
          <Plus className="mr-2 h-4 w-4" />
          New category
        </Button>
      </div>

      {/* =====================================================
          FREE PLAN LIMIT NOTICE

          ONLY SHOWN WHEN:
          - Current plan is Free
          - 3 or more categories exist
      ===================================================== */}

      {!loading && isFreePlan && hasReachedCategoryLimit && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 via-amber-50 to-rose-50">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100">
                <Crown className="h-5 w-5 text-orange-600" />
              </div>

              <div>
                <p className="font-semibold text-orange-950">
                  Free plan limit reached
                </p>

                <p className="mt-1 text-sm text-orange-800">
                  You have used all <strong>{FREE_CATEGORY_LIMIT}</strong>{" "}
                  categories included with your Free plan.
                </p>

                <p className="mt-1 text-xs text-orange-700">
                  Upgrade your plan to create more categories.
                </p>
              </div>
            </div>

            <Button
              onClick={() => router.push("/business/subscription")}
              className="shrink-0 bg-orange-600 text-white hover:bg-orange-700"
            >
              Upgrade plan
              <ArrowUpRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* =====================================================
          CONTENT
      ===================================================== */}

      {loading ? (
        <Card className="p-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin" />
          Loading...
        </Card>
      ) : cats.length === 0 ? (
        <Card className="p-10 text-center">
          <FolderTree className="mx-auto h-12 w-12 text-neutral-300" />

          <div className="mt-3 font-medium">No categories yet</div>

          <p className="mt-1 text-sm text-muted-foreground">
            Categories group products and define shared customization options.
          </p>

          <Button onClick={openNew} className="mt-4">
            <Plus className="mr-2 h-4 w-4" />
            Create first category
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {cats.map((c) => {
              const count = countFor(c.id);

              const hasTemplate =
                (c.customVariants?.length || 0) +
                  (c.customAddons?.length || 0) +
                  Object.values(c.customFlags || {}).filter(Boolean).length >
                0;

              return (
                <motion.div
                  key={c.id}
                  layout
                  initial={{
                    opacity: 0,
                    y: 8,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.95,
                  }}
                >
                  <Card className="group p-5 transition hover:shadow-md">
                    {/* =================================================
                        CATEGORY HEADER
                    ================================================= */}

                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-100 text-2xl">
                          {c.icon || "🍽️"}
                        </div>

                        <div>
                          <div className="font-bold">{c.name}</div>

                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Package className="h-3 w-3" />
                            {count} product
                            {count !== 1 ? "s" : ""}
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

                    {/* CUSTOMIZATION BADGES */}

                    {hasTemplate && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {c.customVariants?.map((v, i) => (
                          <span
                            key={"v" + i}
                            className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] text-blue-700"
                          >
                            {v.name}: {v.options?.length || 0} opts
                          </span>
                        ))}

                        {c.customAddons?.length > 0 && (
                          <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] text-purple-700">
                            {c.customAddons.length} add-on
                            {c.customAddons.length !== 1 ? "s" : ""}
                          </span>
                        )}

                        {c.customFlags?.allowCakeMessage && (
                          <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[10px] text-pink-700">
                            Custom message
                          </span>
                        )}
                      </div>
                    )}

                    {/* CATEGORY ACTIONS */}

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <Link
                        href={`/business/products?category=${c.id}`}
                        className="flex-1"
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 w-full"
                        >
                          <Package className="mr-1.5 h-3 w-3" />
                          Products
                        </Button>
                      </Link>

                      <Link
                        href={`/business/products?new=1&category=${c.id}`}
                        className="flex-1"
                      >
                        <Button size="sm" className="h-8 w-full">
                          <Plus className="mr-1.5 h-3 w-3" />
                          Add product
                        </Button>
                      </Link>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* =====================================================
          CATEGORY DIALOG
      ===================================================== */}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit category" : "New category"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5">
            {/* BASICS */}

            <div className="grid grid-cols-[1fr,auto] gap-3">
              <div>
                <Label>Name *</Label>

                <Input
                  placeholder="e.g. Cakes, Bouquets, Meeting Rooms"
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

            {/* ICONS */}

            <div className="flex flex-wrap gap-1">
              {COMMON_ICONS.map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() =>
                    setF({
                      ...f,
                      icon: i,
                    })
                  }
                  className={`h-8 w-8 rounded-lg text-lg hover:bg-neutral-100 ${
                    f.icon === i
                      ? "bg-neutral-900 text-white hover:bg-neutral-800"
                      : ""
                  }`}
                >
                  {i}
                </button>
              ))}
            </div>

            {/* CUSTOMIZATION TEMPLATE */}

            <div className="rounded-xl border bg-gradient-to-br from-amber-50/50 to-rose-50/30 p-4">
              <div className="mb-1 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-orange-500" />

                <div className="text-sm font-semibold">
                  Product customization template
                </div>
              </div>

              <p className="mb-4 text-xs text-muted-foreground">
                These options will be pre-filled when you add a new product to
                this category. You can still tweak per product.
              </p>

              {/* BOOLEAN FLAGS */}

              <div className="mb-5 space-y-2">
                {FLAG_DEFS.map((fd) => (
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

              {/* VARIANTS */}

              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between">
                  <Label className="text-sm">
                    Variants (size, style, etc.)
                  </Label>

                  {(f.customVariants || []).length === 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={addVariant}
                      className="h-7"
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      Add variant
                    </Button>
                  )}
                </div>

                <div className="space-y-3">
                  {(f.customVariants || []).map((v, vi) => (
                    <Card key={vi} className="bg-white p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <Input
                          placeholder="Variant name (e.g. Size, Duration)"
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
                              placeholder="Option label (e.g. 1 kg)"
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
                      No variants — products in this category will not offer
                      size/style choices.
                    </p>
                  )}
                </div>
              </div>

              {/* ADDONS */}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <Label className="text-sm">Add-ons</Label>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={addAddon}
                    className="h-7"
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    Add-on
                  </Button>
                </div>

                <div className="space-y-1.5">
                  {(f.customAddons || []).map((a, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        placeholder="Add-on name (e.g. Candles, Extra shot)"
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
                      No add-ons — products in this category won't have extras.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* SAVE */}

            <Button onClick={save} disabled={saving} className="h-11 w-full">
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : editing ? (
                "Save changes"
              ) : (
                "Add category"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
