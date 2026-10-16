"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import ConfirmDialog from "@/components/ui/confirm-dialog";

import { normalizeBadges } from "@/lib/badges";
import {
  syncVariantsFromCategory,
  syncAddonsFromCategory,
} from "@/lib/product-sync";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Switch } from "@/components/ui/switch";

import {
  Plus,
  Edit,
  Trash2,
  Search,
  FolderTree,
  X,
  Sparkles,
  Upload,
  Loader2,
  Crown,
  ArrowUpRight,
} from "lucide-react";

import { toast } from "sonner";
import { useOutletStore } from "@/lib/outlet-context";
import { isServiceTemplate } from "@/lib/product-types";

/* =========================================================
   PLAN LIMITS
========================================================= */

const FREE_PRODUCT_LIMIT = 10;
const PAID_PRODUCT_LIMIT = 250;

const FREE_IMAGE_LIMIT = 1;
const PAID_IMAGE_LIMIT = 5;

/* =========================================================
   HELPERS
========================================================= */

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/* =========================================================
   GET PLAN PRICE
========================================================= */

function getPlanPrice(tenant) {
  if (!tenant) return 0;

  const possiblePrices = [
    tenant?.subscription?.planPrice,
    tenant?.subscription?.price,

    tenant?.subscriptionPlan?.price,
    tenant?.subscriptionPlan?.planPrice,

    tenant?.plan?.price,
    tenant?.plan?.planPrice,

    tenant?.planPrice,
  ];

  for (const value of possiblePrices) {
    if (value !== undefined && value !== null && value !== "") {
      const price = Number(value);

      if (Number.isFinite(price)) {
        return price;
      }
    }
  }

  return 0;
}

/* =========================================================
   GET PLAN SLUG
========================================================= */

function getPlanSlug(tenant) {
  if (!tenant) return "";

  return (
    tenant?.subscription?.planSlug ||
    tenant?.subscriptionPlan?.slug ||
    tenant?.plan?.slug ||
    tenant?.subscriptionPlanSlug ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();
}

/* =========================================================
   FREE PLAN CHECK
========================================================= */

function isFreePlan(tenant) {
  /*
   * Paid-vs-free is decided server-side and delivered as the derived
   * `storefrontPro` entitlement (the subscription overview's top-level
   * flag). A real boolean in the payload wins over slug sniffing; the
   * old slug/price sniffing stays only as a fallback for stale cached
   * tenants that don't carry the flag yet.
   */
  if (tenant && typeof tenant.storefrontPro === "boolean") {
    return !tenant.storefrontPro;
  }

  const planSlug = getPlanSlug(tenant);

  if (planSlug) {
    return planSlug === "free";
  }

  return getPlanPrice(tenant) === 0;
}

/* =========================================================
   PRODUCT LIMIT
========================================================= */

function getProductLimit(tenant) {
  return isFreePlan(tenant) ? FREE_PRODUCT_LIMIT : PAID_PRODUCT_LIMIT;
}

/* =========================================================
   IMAGE LIMIT
========================================================= */

function getImageLimit(tenant) {
  return isFreePlan(tenant) ? FREE_IMAGE_LIMIT : PAID_IMAGE_LIMIT;
}

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

/* =========================================================
   BLANK PRODUCT
========================================================= */

const BLANK = {
  name: "",
  description: "",
  categoryId: "",
  price: "",
  discountPrice: "",
  images: "",
  available: true,
  badges: "",
  diet: "veg",
  variants: [],
  addons: [],
  allowCakeMessage: false,
  /*
   * Optional retail stock. Empty string means "not tracked" so the field
   * stays blank for food and services; a number (including 0) turns on the
   * out-of-stock state on the storefront.
   */
  stockQty: "",
};

/* =========================================================
   CATEGORY SCHEMA
========================================================= */

function schemaFor(cat) {
  return {
    showVariants:
      Array.isArray(cat?.customVariants) && cat.customVariants.length > 0,

    showAddons: Array.isArray(cat?.customAddons) && cat.customAddons.length > 0,

    showCakeMessage: !!cat?.customFlags?.allowCakeMessage,
  };
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

function ProductsInner() {
  const params = useSearchParams();
  const router = useRouter();

  const [items, setItems] = useState([]);
  const [cats, setCats] = useState([]);

  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [activeCat, setActiveCat] = useState("all");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [f, setF] = useState(BLANK);

  const [uploadingImage, setUploadingImage] = useState(false);

  const [saving, setSaving] = useState(false);

  const [t, setT] = useState(null);

  const [pendingDeletedImages, setPendingDeletedImages] = useState([]);

  const [pendingImageFiles, setPendingImageFiles] = useState([]);

  const [pendingImagePreviews, setPendingImagePreviews] = useState([]);

  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    product: null,
  });

  /* =========================================================
     SALON DETECTION
  ========================================================= */

  const isSalon = isServiceTemplate(t?.template);

  /*
   * Fallback to localStorage when tenant state has
   * not yet been populated.
   */
  const salonMode = isSalon;

  /*
   * Stock tracking. Only physical-goods businesses count inventory, so the
   * stock field appears for retail-style templates and stays hidden for food
   * (made to order) and salon (services). `stockQty` is left out of the
   * payload entirely elsewhere so it is never touched.
   */
  const stockMode =
    !salonMode &&
    [
      "retail",
      "boutique",
      "florist",
      "florist_shop",
      "stationery",
      "grocery",
      "supermarket",
      "electronics",
      "pharmacy",
      "pet_store",
      "bookstore",
    ].includes(String(t?.template || "").toLowerCase());

  /* =========================================================
     DYNAMIC LABELS
  ========================================================= */

  const labels = salonMode
    ? {
        item: "Service",
        items: "Services",

        newItem: "New service",
        addItem: "Add service",

        noItems: "No services",
        noItemsInCategory: "No services in this category yet.",

        addOne: "Add service",

        search: "Search services...",

        manageCategories: "Manage categories",

        createCategory: "Create a service category first",

        noCategories: "No service categories yet",

        categoryRequired:
          "You need at least one service category to add services.",

        namePlaceholder: "e.g. Hair Cut, Facial, Hair Colour",

        descriptionPlaceholder: "Short description of the service...",

        availableLabel: "Available for booking",

        categoryTemplate: "Fields below come from the service category",

        standardFields: "Only standard service fields are shown.",

        badgesPlaceholder: "Popular, New, Premium...",

        customMessage: "Customer message",

        variantTitle: "Service variants",

        addonTitle: "Add-ons",

        firstOptionText:
          "First option uses the base service price and cannot be adjusted.",

        variantDescription:
          "Option labels are defined in the category. You can tune the per-service price delta above.",

        addonDescription:
          "Add-on names come from the category. You can override the price above.",
      }
    : {
        item: "Product",
        items: "Products",

        newItem: "New product",
        addItem: "Add product",

        noItems: "No products",
        noItemsInCategory: "No products in this category yet.",

        addOne: "Add product",

        search: "Search products...",

        manageCategories: "Manage categories",

        createCategory: "Create a category first",

        noCategories: "No categories yet",

        categoryRequired: "You need at least one category to add products.",

        namePlaceholder: "e.g. Chocolate Truffle Cake",

        descriptionPlaceholder: "Short mouth-watering description...",

        availableLabel: "Available for order",

        categoryTemplate: "Fields below come from the category template",

        standardFields: "Only standard fields are shown.",

        badgesPlaceholder: "Bestseller, New, Popular...",

        customMessage: "Custom message",

        variantTitle: "Variants (inherited from category)",

        addonTitle: "Add-ons (inherited from category)",

        firstOptionText:
          "First option uses the base product price and cannot be adjusted.",

        variantDescription:
          "Option labels are defined in the category. You can tune the per-product price delta above.",

        addonDescription:
          "Add-on names come from the category. You can override the price above.",
      };

  /* =========================================================
     PLAN INFORMATION
  ========================================================= */

  const freePlan = isFreePlan(t);

  const productLimit = getProductLimit(t);

  const imageLimit = getImageLimit(t);

  const productLimitReached = freePlan && items.length >= FREE_PRODUCT_LIMIT;

  /* =========================================================
     LOAD BUSINESS + SUBSCRIPTION
  ========================================================= */

  useEffect(() => {
    const loadBusinessSubscription = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        if (!token) {
          toast.error("Authentication required");
          return;
        }

        const headers = {
          Authorization: `Bearer ${token}`,
        };

        const [meRes, subscriptionRes] = await Promise.all([
          fetch("/api/business/me", {
            headers,
          }),

          fetch("/api/business/subscription?action=overview", {
            headers,
          }),
        ]);

        const meData = await meRes.json();

        const subscriptionData = await subscriptionRes.json();

        if (!meRes.ok) {
          throw new Error(
            meData.error || "Failed to load business information.",
          );
        }

        if (!subscriptionRes.ok) {
          throw new Error(
            subscriptionData.error ||
              "Failed to load subscription information.",
          );
        }

        const tenant = meData.tenant || {};

        const subscription = subscriptionData.subscription || null;

        const normalizedTenant = {
          ...tenant,

          /*
           * The overview answers the derived Storefront Pro entitlement;
           * it may be undefined on a stale response, in which case
           * isFreePlan falls back to slug/price sniffing.
           */
          storefrontPro: subscriptionData.storefrontPro,

          subscription,

          subscriptionPlan: subscription
            ? {
                id: subscription.planId,

                name: subscription.planName,

                slug: subscription.planSlug,

                price: Number(subscription.planPrice || 0),

                durationDays: subscription.durationDays,

                description: subscription.planDescription,

                features: subscription.planFeatures,
              }
            : tenant.subscriptionPlan,
        };

        setT(normalizedTenant);

        /*
         * Keep localStorage tenant synchronized.
         *
         * This is important because the salon mode
         * uses indocia-tenant as the immediate fallback.
         */
        try {
          localStorage.setItem(
            "indocia-tenant",
            JSON.stringify(normalizedTenant),
          );
        } catch (error) {
          console.error("Failed to update stored tenant:", error);
        }
      } catch (error) {
        console.error("Business subscription load error:", error);

        toast.error(
          error?.message || "Failed to load subscription information.",
        );
      }
    };

    loadBusinessSubscription();
  }, []);

  /* =========================================================
     LOAD PRODUCTS
  ========================================================= */

  const outletId = useOutletStore((s) => s.outletId);

  const load = async () => {
    setLoading(true);

    try {
      const token = localStorage.getItem("indocia-token");

      /*
       * Outlet context switch: scope the catalog to the selected
       * branch (shared rows with no outlet are always included).
       */
      const d = await fetch(
        `/api/business/products${outletId && outletId !== "all" ? `?outletId=${encodeURIComponent(outletId)}` : ""}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      ).then((r) => r.json());

      setItems(d.products || []);

      setCats(d.categories || []);

      return d.categories || [];
    } catch (error) {
      console.error("Products load error:", error);

      toast.error(`Failed to load ${labels.items.toLowerCase()}`);

      return [];
    } finally {
      setLoading(false);
    }
  };

  /* =========================================================
     INITIAL LOAD
  ========================================================= */

  useEffect(() => {
    load().then((loaded) => {
      const preCat = params.get("category");

      const isNew = params.get("new") === "1";

      if (preCat) {
        setActiveCat(preCat);
      }

      if (isNew) {
        openNewInCat(preCat, loaded);

        router.replace(
          "/business/products" + (preCat ? `?category=${preCat}` : ""),
          {
            scroll: false,
          },
        );
      }
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outletId]);

  /* =========================================================
     CATEGORY TEMPLATE
  ========================================================= */

  const applyCategoryTemplate = (categoryId, allCats, existing = null) => {
    const cat = (allCats || cats).find((c) => c.id === categoryId);

    if (!cat) {
      return {
        variants: existing?.variants || [],

        addons: existing?.addons || [],

        allowCakeMessage: false,
      };
    }

    /*
     * Variants/addons are defined by the category. Rebuild them from the
     * category's current definitions, carrying over the product's own
     * price deltas/prices by label/name. New options appear, deleted
     * options drop away — historical orders keep their own snapshot.
     */
    return {
      variants: syncVariantsFromCategory(
        existing?.variants,
        cat.customVariants,
      ).map((v) => ({ ...v, id: crypto.randomUUID() })),

      addons: syncAddonsFromCategory(existing?.addons, cat.customAddons).map(
        (a) => ({ ...a, id: crypto.randomUUID() }),
      ),

      allowCakeMessage: !!cat.customFlags?.allowCakeMessage,
    };
  };

  /* =========================================================
     CHECK WHETHER NEW ITEM IS ALLOWED
  ========================================================= */

  const canAddNewProduct = () => {
    if (!freePlan) {
      if (items.length >= PAID_PRODUCT_LIMIT) {
        toast.error(
          `Your plan allows up to ${PAID_PRODUCT_LIMIT} ${labels.items.toLowerCase()}.`,
        );

        return false;
      }

      return true;
    }

    if (items.length >= FREE_PRODUCT_LIMIT) {
      toast.error(
        `The free plan allows up to ${FREE_PRODUCT_LIMIT} ${labels.items.toLowerCase()}.`,
      );

      toast.info("Enable the Storefront Pro feature to add more.");

      router.push("/business/features");

      return false;
    }

    return true;
  };

  /* =========================================================
     CREATE NEW ITEM
  ========================================================= */

  const openNewInCat = (categoryId = null, loaded = null) => {
    if (!canAddNewProduct()) {
      return;
    }

    const availableCats = loaded || cats;

    const catId =
      categoryId ||
      (activeCat !== "all" ? activeCat : availableCats[0]?.id || "");

    const tpl = applyCategoryTemplate(catId, availableCats);

    setEditing(null);

    setPendingDeletedImages([]);

    setPendingImageFiles([]);

    setPendingImagePreviews([]);

    setF({
      ...BLANK,
      categoryId: catId,
      diet: salonMode ? "women" : "veg",
      ...tpl,
    });

    setOpen(true);
  };

  /* =========================================================
     EDIT ITEM
  ========================================================= */

  const openEdit = (p) => {
    setEditing(p);

    setPendingDeletedImages([]);

    setPendingImageFiles([]);

    setPendingImagePreviews([]);

    setF({
      name: p.name,

      description: p.description || "",

      categoryId: p.categoryId,

      price: p.price,

      discountPrice: p.discountPrice || "",

      images: (p.images || []).join(","),

      available: p.available !== false,

      badges: normalizeBadges(p.badges).join(", "),

      /*
       * Keep database values as veg/nonveg
       * for compatibility.
       *
       * Salon UI simply displays them as
       * Men/Women.
       */
      diet: p.diet || "veg",

      /*
       * Reflect the category's current variants/addons, carrying over
       * this product's price deltas and addon prices. A variant/option
       * removed from the category can therefore never be re-saved.
       */
      ...applyCategoryTemplate(p.categoryId, cats, p),

      /* Per-product choice, seeded from the category at creation. */
      allowCakeMessage: !!p.allowCakeMessage,

      /* Blank means untracked; 0 is a real, meaningful count. */
      stockQty:
        p.stockQty === null || p.stockQty === undefined ? "" : String(p.stockQty),
    });

    setOpen(true);
  };

  /* =========================================================
     CATEGORY CHANGE
  ========================================================= */

  const onCategoryChange = (newCatId) => {
    const cat = cats.find((c) => c.id === newCatId);

    if (!cat) {
      setF({
        ...f,
        categoryId: newCatId,
      });

      return;
    }

    const tpl = applyCategoryTemplate(newCatId);

    setF({
      ...f,
      categoryId: newCatId,
      ...tpl,
    });
  };

  /* =========================================================
     EXISTING IMAGE COUNT
  ========================================================= */

  const getExistingImageCount = () => {
    return f.images
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean).length;
  };

  /* =========================================================
     SELECT IMAGES
  ========================================================= */

  const selectProductImages = (files) => {
    if (!files?.length) {
      return;
    }

    const selectedFiles = Array.from(files);

    const existingCount = getExistingImageCount();

    const currentPendingCount = pendingImageFiles.length;

    const availableSlots = imageLimit - existingCount - currentPendingCount;

    if (availableSlots <= 0) {
      toast.error(
        `Maximum ${imageLimit} image${
          imageLimit !== 1 ? "s" : ""
        } allowed for your plan.`,
      );

      if (freePlan) {
        toast.info("Enable the Storefront Pro feature to add more images per item.");
      }

      return;
    }

    if (selectedFiles.length > availableSlots) {
      toast.error(
        `You can only add ${availableSlots} more image${
          availableSlots !== 1 ? "s" : ""
        }. Maximum ${imageLimit} image${
          imageLimit !== 1 ? "s" : ""
        } allowed for your plan.`,
      );

      return;
    }

    const invalidFile = selectedFiles.find(
      (file) => !file.type.startsWith("image/"),
    );

    if (invalidFile) {
      toast.error("Only image files are allowed");

      return;
    }

    const oversizedFile = selectedFiles.find(
      (file) => file.size > MAX_IMAGE_SIZE,
    );

    if (oversizedFile) {
      toast.error(`"${oversizedFile.name}" is larger than 5MB`);

      return;
    }

    const newFiles = [...pendingImageFiles, ...selectedFiles];

    setPendingImageFiles(newFiles);

    const previews = newFiles.map((file) => URL.createObjectURL(file));

    setPendingImagePreviews(previews);

    toast.success(
      `${selectedFiles.length} image${
        selectedFiles.length !== 1 ? "s" : ""
      } selected`,
    );
  };

  /* =========================================================
     REMOVE PENDING IMAGE
  ========================================================= */

  const removePendingImage = (index) => {
    const files = pendingImageFiles.filter((_, i) => i !== index);

    setPendingImageFiles(files);

    setPendingImagePreviews((prev) => {
      const removed = prev[index];

      if (removed) {
        URL.revokeObjectURL(removed);
      }

      return prev.filter((_, i) => i !== index);
    });
  };

  /* =========================================================
     CLEANUP PREVIEW URLS
  ========================================================= */

  useEffect(() => {
    return () => {
      pendingImagePreviews.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  /* =========================================================
     REMOVE EXISTING IMAGE
  ========================================================= */

  const removeProductImage = (index) => {
    const images = f.images
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

    const imageToRemove = images[index];

    if (!imageToRemove) {
      return;
    }

    setPendingDeletedImages((prev) => {
      if (prev.includes(imageToRemove)) {
        return prev;
      }

      return [...prev, imageToRemove];
    });

    setF({
      ...f,
      images: images.filter((_, i) => i !== index).join(","),
    });
  };

  /* =========================================================
     BULK CLOUDINARY UPLOAD
  ========================================================= */

  const uploadPendingProductImages = async (productId) => {
    if (!pendingImageFiles.length) {
      return [];
    }

    if (!t?._id && !t?.id) {
      throw new Error("Storefront information not loaded");
    }

    const token = localStorage.getItem("indocia-token");

    const formData = new FormData();

    pendingImageFiles.forEach((file) => {
      formData.append("files", file);
    });

    formData.append("storefrontId", t._id || t.id);

    formData.append("folder", `products/${productId}`);

    formData.append("type", "image");

    const res = await fetch("/api/business/upload-images", {
      method: "POST",

      headers: {
        Authorization: `Bearer ${token}`,
      },

      body: formData,
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Image upload failed");
    }

    return data.images || [];
  };

  /* =========================================================
     DELETE CLOUDINARY IMAGES
  ========================================================= */

  const deleteImagesFromCloudinary = async (images) => {
    if (!images?.length) {
      return true;
    }

    if (!t?._id && !t?.id) {
      console.error(
        "Cannot delete Cloudinary images: storefront information missing",
      );

      return false;
    }

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/delete-image", {
        method: "DELETE",

        headers: {
          "Content-Type": "application/json",

          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          storefrontId: t._id || t.id,

          images,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        console.error("Cloudinary delete failed:", data);

        return false;
      }

      return data.success === true;
    } catch (error) {
      console.error("Cloudinary delete error:", error);

      return false;
    }
  };

  /* =========================================================
     SAVE PRODUCT / SERVICE
  ========================================================= */

  const save = async () => {
    if (!f.name.trim()) {
      return toast.error(`${labels.item} name required`);
    }

    if (!f.categoryId) {
      return toast.error("Please choose a category");
    }

    if (!f.price) {
      return toast.error("Price required");
    }

    if (!editing && !canAddNewProduct()) {
      return;
    }

    const cat = cats.find((c) => c.id === f.categoryId);

    const s = schemaFor(cat);

    const token = localStorage.getItem("indocia-token");

    /* =======================================================
       PREPARE VARIANTS
    ======================================================= */

    const variants = s.showVariants
      ? (f.variants || [])
          .map((v) => ({
            name: v.name?.trim(),

            options: (v.options || [])
              .map((o, oi) => ({
                label: o.label?.trim(),

                priceDelta: oi === 0 ? 0 : Number(o.priceDelta) || 0,
              }))
              .filter((o) => o.label),
          }))
          .filter((v) => v.name && v.options.length)
      : [];

    /* =======================================================
       PREPARE ADDONS
    ======================================================= */

    const addons = s.showAddons
      ? (f.addons || [])
          .map((a) => ({
            name: a.name?.trim(),

            price: Number(a.price) || 0,
          }))
          .filter((a) => a.name)
      : [];

    /* =======================================================
       EXISTING IMAGES
    ======================================================= */

    const existingImages = f.images
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

    /* =======================================================
       IMAGE LIMIT SAFETY CHECK
    ======================================================= */

    if (existingImages.length + pendingImageFiles.length > imageLimit) {
      return toast.error(
        `Maximum ${imageLimit} image${
          imageLimit !== 1 ? "s" : ""
        } allowed for your plan.`,
      );
    }

    /* =======================================================
       PRODUCT BODY
    ======================================================= */

    const body = {
      name: f.name.trim(),

      description: f.description,

      categoryId: f.categoryId,

      price: Number(f.price),

      discountPrice: f.discountPrice ? Number(f.discountPrice) : null,

      images: existingImages,

      badges: f.badges
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),

      available: !!f.available,

      /*
       * Keep database values unchanged:
       *
       * veg     -> restaurant Veg / salon Men
       * nonveg  -> restaurant Non-veg / salon Women
       */
      diet: salonMode ? f.diet || "unisex" : f.diet || "veg",

      variants,

      addons,

      /*
       * Cake message is restaurant-only.
       */
      allowCakeMessage:
        !salonMode && s.showCakeMessage ? !!f.allowCakeMessage : false,

      /*
       * Only sent for stock-tracked templates. Omitted otherwise so a PATCH
       * never clears a count and a POST simply leaves it null.
       */
      ...(stockMode
        ? {
            stockQty:
              f.stockQty === "" || f.stockQty === null
                ? null
                : Math.max(0, Math.floor(Number(f.stockQty))),
          }
        : {}),
    };

    const url = editing
      ? `/api/business/products/${editing.id}`
      : "/api/business/products";

    const method = editing ? "PUT" : "POST";

    try {
      setSaving(true);

      setUploadingImage(pendingImageFiles.length > 0);

      /* =====================================================
         STEP 1
         SAVE PRODUCT
      ===================================================== */

      const res = await fetch(url, {
        method,

        headers: {
          "Content-Type": "application/json",

          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify(body),
      });

      const d = await res.json();

      if (!res.ok) {
        /*
         * Plan/product/image limits are enforced server-side too; surface
         * them with the same deep-link the category limit uses instead of
         * a generic failure toast.
         */
        if (
          res.status === 403 &&
          (d?.code === "PRODUCT_LIMIT_REACHED" ||
            d?.code === "IMAGE_LIMIT_REACHED")
        ) {
          toast.error(
            d?.error ||
              "Plan limit reached. Enable the Storefront Pro feature to add more.",
          );

          router.push("/business/features");

          return;
        }

        throw new Error(
          d.error || `Failed to save ${labels.item.toLowerCase()}`,
        );
      }

      const savedProduct = d.product || d;

      const productId = editing?.id || savedProduct?.id;

      if (!productId) {
        throw new Error(
          `${labels.item} saved but ${labels.item.toLowerCase()} ID was not returned`,
        );
      }

      /* =====================================================
         STEP 2
         UPLOAD SELECTED IMAGES
      ===================================================== */

      if (pendingImageFiles.length > 0) {
        toast.loading(`Uploading ${labels.item.toLowerCase()} images...`, {
          id: "product-image-upload",
        });

        const uploadedImagesData = await uploadPendingProductImages(productId);

        if (uploadedImagesData.length > 0) {
          const uploadedImages = uploadedImagesData.map((image) => image.url);

          const finalImages = [...existingImages, ...uploadedImages].slice(
            0,
            imageLimit,
          );

          /* ===============================================
             STEP 3
             SAVE CLOUDINARY URLS
          =============================================== */

          const imageUpdateRes = await fetch(
            `/api/business/products/${productId}`,
            {
              method: "PUT",

              headers: {
                "Content-Type": "application/json",

                Authorization: `Bearer ${token}`,
              },

              body: JSON.stringify({
                ...body,

                images: finalImages,
              }),
            },
          );

          const imageUpdateData = await imageUpdateRes.json();

          if (!imageUpdateRes.ok) {
            throw new Error(
              imageUpdateData.error ||
                "Images uploaded but product image update failed",
            );
          }
        }

        toast.success("Images uploaded", {
          id: "product-image-upload",
        });
      }

      /* =====================================================
         STEP 4
         DELETE REMOVED CLOUDINARY IMAGES
      ===================================================== */

      if (editing && pendingDeletedImages.length > 0) {
        const deleted = await deleteImagesFromCloudinary(pendingDeletedImages);

        if (!deleted) {
          toast.warning(
            "Saved successfully, but some removed images could not be deleted from Cloudinary",
          );
        }
      }

      /* =====================================================
         CLEANUP
      ===================================================== */

      setPendingDeletedImages([]);

      setPendingImageFiles([]);

      setPendingImagePreviews([]);

      setOpen(false);

      toast.success(
        editing ? `${labels.item} updated` : `${labels.item} added`,
      );

      await load();
    } catch (error) {
      console.error("Product save error:", error);

      toast.error(
        error?.message || `Failed to save ${labels.item.toLowerCase()}`,
      );
    } finally {
      setUploadingImage(false);

      setSaving(false);
    }
  };

  /* =========================================================
     DELETE PRODUCT / SERVICE
  ========================================================= */

  const del = (p) => {
    setConfirmDelete({
      open: true,
      product: p,
    });
  };

  const handleDeleteProduct = async () => {
    const p = confirmDelete.product;

    if (!p) return;

    setConfirmDelete({
      open: false,
      product: null,
    });

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/products/${p.id}`, {
        method: "DELETE",

        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        const data = await res.json();

        return toast.error(
          data.error || `Failed to delete ${labels.item.toLowerCase()}`,
        );
      }

      toast.success(`${labels.item} deleted`);

      if (p.images?.length > 0 && p.id && (t?._id || t?.id)) {
        fetch("/api/business/delete-folder", {
          method: "DELETE",

          headers: {
            "Content-Type": "application/json",

            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            storefrontId: t._id || t.id,

            folder: "products/" + p.id,
          }),
        }).catch((error) =>
          console.error("Delete product folder error:", error),
        );
      }

      await load();
    } catch (error) {
      console.error("Product delete error:", error);

      toast.error(
        error?.message || `Failed to delete ${labels.item.toLowerCase()}`,
      );
    }
  };

  /* =========================================================
     FILTER
  ========================================================= */

  const filtered = useMemo(() => {
    let list = items;

    if (activeCat !== "all") {
      list = list.filter((p) => p.categoryId === activeCat);
    }

    if (q) {
      const s = q.toLowerCase();

      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(s) ||
          p.description?.toLowerCase().includes(s),
      );
    }

    return list;
  }, [items, activeCat, q]);

  /* =========================================================
     CATEGORY COUNT
  ========================================================= */

  const countFor = (cid) => items.filter((p) => p.categoryId === cid).length;

  /* =========================================================
     VARIANT UPDATE
  ========================================================= */

  const updateVariantOption = (vi, oi, patch) => {
    const nv = f.variants.map((v, i) =>
      i === vi
        ? {
            ...v,

            options: v.options.map((o, j) =>
              j === oi
                ? {
                    ...o,
                    ...patch,
                  }
                : o,
            ),
          }
        : v,
    );

    setF({
      ...f,
      variants: nv,
    });
  };

  /* =========================================================
     ADDON UPDATE
  ========================================================= */

  const updateAddon = (i, patch) =>
    setF({
      ...f,

      addons: f.addons.map((a, idx) =>
        idx === i
          ? {
              ...a,
              ...patch,
            }
          : a,
      ),
    });

  const currentCat = cats.find((c) => c.id === f.categoryId);

  const schema = schemaFor(currentCat);

  /*
   * Cake message is never considered
   * an extra for salon.
   */
  const anyExtra =
    schema.showVariants ||
    schema.showAddons ||
    (!salonMode && schema.showCakeMessage);

  const existingImageCount = getExistingImageCount();

  const totalImageCount = existingImageCount + pendingImageFiles.length;

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="max-w-6xl">
      {/* =====================================================
          DELETE CONFIRMATION
      ===================================================== */}

      <ConfirmDialog
        open={confirmDelete.open}
        title={`Delete ${labels.item.toLowerCase()}?`}
        message={
          <>
            Are you sure you want to delete{" "}
            <span className="font-semibold text-red-600">
              "{confirmDelete.product?.name}"
            </span>
            ? This action cannot be undone.
          </>
        }
        confirmText="Delete"
        cancelText="Cancel"
        onCancel={() =>
          setConfirmDelete({
            open: false,
            product: null,
          })
        }
        onConfirm={handleDeleteProduct}
      />

      {/* =====================================================
          HEADER
      ===================================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">{labels.items}</h1>

          <p className="text-sm text-muted-foreground">
            {salonMode ? "Manage your services" : "Manage your menu items"}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1">
          <Button onClick={() => openNewInCat()} disabled={!t || loading}>
            <Plus className="h-4 w-4 mr-2" />
            {labels.newItem}
          </Button>

          {freePlan && (
            <span
              className={`text-xs ${
                productLimitReached
                  ? "text-red-600 font-medium"
                  : "text-muted-foreground"
              }`}
            >
              {items.length}/{FREE_PRODUCT_LIMIT} {labels.items.toLowerCase()}{" "}
              added
            </span>
          )}

          {!freePlan && t && (
            <span className="text-xs text-muted-foreground">
              {items.length}/{PAID_PRODUCT_LIMIT} {labels.items.toLowerCase()}
            </span>
          )}
        </div>
      </div>

      {/* =====================================================
          FREE PLAN LIMIT NOTICE
      ===================================================== */}

      {productLimitReached && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 via-amber-50 to-rose-50">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100">
                <Crown className="h-5 w-5 text-orange-600" />
              </div>

              <div>
                <p className="font-semibold text-orange-950">
                  Storefront Pro not enabled
                </p>

                <p className="mt-1 text-sm text-orange-800">
                  The free plan allows up to{" "}
                  <strong>
                    {items.length}/{FREE_PRODUCT_LIMIT}
                  </strong>{" "}
                  {labels.items.toLowerCase()} across all categories and 1 image
                  per {labels.item.toLowerCase()}.
                </p>

                <p className="mt-1 text-xs text-orange-700">
                  Enable the Storefront Pro feature to add more{" "}
                  {labels.items.toLowerCase()} and images.
                </p>
              </div>
            </div>

            <Button
              onClick={() => router.push("/business/features")}
              className="shrink-0 bg-orange-600 text-white hover:bg-orange-700"
            >
              Enable Storefront Pro
              <ArrowUpRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* =====================================================
          SEARCH
      ===================================================== */}

      <div className="relative mb-4">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />

        <Input
          value={q}
          maxLength={50}
          onChange={(e) => setQ(e.target.value)}
          placeholder={labels.search}
          className="pl-9"
        />
      </div>

      {/* =====================================================
          NO CATEGORIES
      ===================================================== */}

      {cats.length === 0 && !loading ? (
        <Card className="p-8 text-center">
          <FolderTree className="h-10 w-10 mx-auto text-neutral-300" />

          <div className="mt-3 font-medium">{labels.noCategories}</div>

          <p className="text-sm text-muted-foreground mt-1">
            {labels.categoryRequired}
          </p>

          <Link href="/business/categories">
            <Button className="mt-4">
              <Plus className="h-4 w-4 mr-2" />
              {labels.createCategory}
            </Button>
          </Link>
        </Card>
      ) : (
        <>
          {/* =================================================
              CATEGORIES
          ================================================= */}

          <div className="flex flex-wrap gap-2 mb-6">
            <button
              onClick={() => setActiveCat("all")}
              className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
                activeCat === "all"
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white hover:bg-neutral-50"
              }`}
            >
              All <span className="opacity-70">({items.length})</span>
            </button>

            {cats.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveCat(c.id)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
                  activeCat === c.id
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white hover:bg-neutral-50"
                }`}
              >
                <span className="mr-1">{c.icon}</span>
                {c.name} <span className="opacity-70">({countFor(c.id)})</span>
              </button>
            ))}

            <Link
              href="/business/categories"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm text-neutral-500 hover:text-neutral-900 border border-dashed"
            >
              <FolderTree className="h-3.5 w-3.5" />
              {labels.manageCategories}
            </Link>
          </div>

          {/* =================================================
              PRODUCT LIST
          ================================================= */}

          {activeCat === "all" ? (
            <div className="space-y-8">
              {cats.map((c) => {
                const catProducts = filtered.filter(
                  (p) => p.categoryId === c.id,
                );

                if (catProducts.length === 0 && q) {
                  return null;
                }

                return (
                  <section key={c.id}>
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-base md:text-lg font-bold flex items-center gap-2">
                        <span className="text-xl">{c.icon}</span>

                        {c.name}

                        <span className="text-sm font-normal text-muted-foreground">
                          ({catProducts.length})
                        </span>
                      </h2>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openNewInCat(c.id)}
                        disabled={!t || loading}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Add
                      </Button>
                    </div>

                    {catProducts.length === 0 ? (
                      <Card className="p-6 text-center text-sm text-muted-foreground border-dashed">
                        {labels.noItemsInCategory}{" "}
                        <button
                          onClick={() => openNewInCat(c.id)}
                          className="underline"
                        >
                          {labels.addOne}
                        </button>
                      </Card>
                    ) : (
                      <div className="grid gap-2">
                        <AnimatePresence>
                          {catProducts.map((p) => (
                            <ProductRow
                              key={p.id}
                              p={p}
                              onEdit={openEdit}
                              onDelete={del}
                              salonMode={salonMode}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-2">
              {filtered.length === 0 ? (
                <Card className="p-6 text-center text-sm text-muted-foreground border-dashed">
                  {labels.noItems}.{" "}
                  <button
                    onClick={() => openNewInCat(activeCat)}
                    className="underline"
                  >
                    {labels.addOne}
                  </button>
                </Card>
              ) : (
                <AnimatePresence>
                  {filtered.map((p) => (
                    <ProductRow
                      key={p.id}
                      p={p}
                      onEdit={openEdit}
                      onDelete={del}
                      salonMode={salonMode}
                    />
                  ))}
                </AnimatePresence>
              )}
            </div>
          )}
        </>
      )}

      {/* =====================================================
          PRODUCT / SERVICE DIALOG
      ===================================================== */}

      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (uploadingImage) {
            return;
          }

          setOpen(value);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit ${labels.item.toLowerCase()}` : labels.newItem}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* =================================================
                CATEGORY
            ================================================= */}

            <div>
              <Label>Category *</Label>

              <Select value={f.categoryId} onValueChange={onCategoryChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose category" />
                </SelectTrigger>

                <SelectContent>
                  {cats.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      <span className="mr-2">{c.icon}</span>

                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {currentCat &&
                (anyExtra ? (
                  <div className="mt-2 text-xs text-orange-600 bg-orange-50 rounded px-2 py-1 inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    {labels.categoryTemplate} "{currentCat.name}"
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-muted-foreground italic">
                    "{currentCat.name}" {labels.standardFields}
                  </div>
                ))}
            </div>

            {/* =================================================
                NAME
            ================================================= */}

            <div>
              <Label>{labels.item} name *</Label>

              <Input
                placeholder={labels.namePlaceholder}
                value={f.name}
                maxLength={50}
                onChange={(e) =>
                  setF({
                    ...f,
                    name: e.target.value,
                  })
                }
              />
            </div>

            {/* =================================================
                DESCRIPTION
            ================================================= */}

            <div>
              <Label>Description</Label>

              <Textarea
                placeholder={labels.descriptionPlaceholder}
                maxLength={500}
                value={f.description}
                onChange={(e) =>
                  setF({
                    ...f,
                    description: e.target.value,
                  })
                }
                rows={2}
              />
            </div>

            {/* =================================================
                PRICE
            ================================================= */}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Price (₹) *</Label>

                <Input
                  type="number"
                  placeholder="499"
                  value={f.price}
                  maxLength={5}
                  onChange={(e) =>
                    setF({
                      ...f,
                      price: e.target.value,
                    })
                  }
                />
              </div>

              <div>
                <Label>Discount price (₹)</Label>

                <Input
                  type="number"
                  placeholder="optional"
                  value={f.discountPrice}
                  maxLength={5}
                  onChange={(e) =>
                    setF({
                      ...f,
                      discountPrice: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            {/* =================================================
                STOCK (retail only)
            ================================================= */}

            {stockMode && (
              <div>
                <Label>Stock quantity</Label>

                <Input
                  type="number"
                  min="0"
                  placeholder="Leave blank if not tracked"
                  value={f.stockQty}
                  onChange={(e) =>
                    setF({
                      ...f,
                      stockQty: e.target.value,
                    })
                  }
                />

                <p className="mt-1 text-xs text-muted-foreground">
                  Set to 0 to mark it out of stock. Leave blank to sell
                  without a limit.
                </p>
              </div>
            )}

            {/* =================================================
                IMAGES
            ================================================= */}

            <div>
              <div className="flex items-center justify-between">
                <Label>{salonMode ? "Service images" : "Product images"}</Label>

                <span className="text-xs text-muted-foreground">
                  {totalImageCount}/{imageLimit}
                </span>
              </div>

              {freePlan && (
                <div className="mt-1 text-xs text-amber-600">
                  Free plan allows 1 image per {labels.item.toLowerCase()}.
                </div>
              )}

              {!freePlan && (
                <div className="mt-1 text-xs text-muted-foreground">
                  Your plan allows up to {PAID_IMAGE_LIMIT} images per{" "}
                  {labels.item.toLowerCase()}.
                </div>
              )}

              <div className="mt-2 space-y-3">
                {/* Upload area */}

                <label
                  className={`flex items-center justify-center border-2 border-dashed rounded-lg p-6 transition ${
                    uploadingImage || totalImageCount >= imageLimit
                      ? "opacity-60 cursor-not-allowed"
                      : "cursor-pointer hover:bg-neutral-50"
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={uploadingImage || totalImageCount >= imageLimit}
                    onChange={(e) => {
                      selectProductImages(e.target.files);

                      e.target.value = "";
                    }}
                  />

                  <div className="text-center">
                    <Upload className="h-6 w-6 mx-auto mb-2 text-neutral-500" />

                    <div className="text-sm font-medium">
                      {uploadingImage
                        ? "Uploading..."
                        : totalImageCount >= imageLimit
                          ? `Maximum ${imageLimit} image${
                              imageLimit !== 1 ? "s" : ""
                            } selected`
                          : "Click to select images"}
                    </div>

                    <div className="text-xs text-muted-foreground mt-1">
                      JPG, PNG, WEBP · Max 5MB each · Maximum {imageLimit} image
                      {imageLimit !== 1 ? "s" : ""} per{" "}
                      {labels.item.toLowerCase()}
                    </div>
                  </div>
                </label>

                {/* EXISTING IMAGES */}

                {f.images && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-2">
                      Uploaded images
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                      {f.images
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean)
                        .map((url, index) => (
                          <div
                            key={`${url}-${index}`}
                            className="relative aspect-square rounded-lg overflow-hidden border bg-neutral-100"
                          >
                            <img
                              src={url}
                              alt={`${labels.item} image ${index + 1}`}
                              className="w-full h-full object-cover"
                            />

                            <button
                              type="button"
                              onClick={() => removeProductImage(index)}
                              className="absolute top-1 right-1 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                            >
                              <X className="h-4 w-4" />
                            </button>

                            {index === 0 && (
                              <div className="absolute bottom-1 left-1 right-1">
                                <span className="text-[10px] bg-black/70 text-white px-2 py-1 rounded">
                                  Main image
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* PENDING IMAGES */}

                {pendingImageFiles.length > 0 && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-2">
                      Waiting for upload ({pendingImageFiles.length})
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                      {pendingImageFiles.map((file, index) => (
                        <div
                          key={`${file.name}-${file.size}-${index}`}
                          className="relative aspect-square rounded-lg overflow-hidden border bg-neutral-100"
                        >
                          <img
                            src={pendingImagePreviews[index]}
                            alt={file.name}
                            className="w-full h-full object-cover"
                          />

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => removePendingImage(index)}
                            className="absolute top-1 right-1 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                          >
                            <X className="h-4 w-4" />
                          </button>

                          {existingImageCount === 0 && index === 0 && (
                            <div className="absolute bottom-1 left-1 right-1">
                              <span className="text-[10px] bg-black/70 text-white px-2 py-1 rounded">
                                Main image
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* PENDING DELETED */}

                {pendingDeletedImages.length > 0 && (
                  <div className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                    {pendingDeletedImages.length} image
                    {pendingDeletedImages.length !== 1 ? "s" : ""} marked for
                    deletion. They will be removed from Cloudinary after you
                    save.
                  </div>
                )}
              </div>
            </div>

            {/* =================================================
                BADGES
            ================================================= */}

            <div>
              <Label>Badges</Label>

              <Input
                placeholder={labels.badgesPlaceholder}
                value={f.badges}
                maxLength={15}
                onChange={(e) =>
                  setF({
                    ...f,
                    badges: e.target.value,
                  })
                }
              />
            </div>

            {/* =================================================
                MEN / WOMEN OR VEG / NON-VEG
            ================================================= */}

            <div>
              <Label>{salonMode ? "Gender" : "Diet"}</Label>

              <div className="mt-2 flex gap-2">
                {(salonMode
                  ? ["men", "women", "unisex"]
                  : ["veg", "nonveg"]
                ).map((option) => {
                  const selected = f.diet === option;

                  const displayLabel = salonMode
                    ? option === "men"
                      ? "Men"
                      : option === "women"
                        ? "Women"
                        : "Unisex"
                    : option === "veg"
                      ? "Veg"
                      : "Non-veg";

                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() =>
                        setF({
                          ...f,
                          diet: option,
                        })
                      }
                      className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                        selected
                          ? "bg-neutral-900 text-white"
                          : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                      }`}
                    >
                      {displayLabel}
                    </button>
                  );
                })}
              </div>

              {salonMode && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Select whether this service is intended for men or women.
                </p>
              )}
            </div>

            {/* =================================================
                AVAILABLE
            ================================================= */}

            <div className="flex items-center gap-3">
              <Switch
                checked={f.available}
                onCheckedChange={(v) =>
                  setF({
                    ...f,
                    available: v,
                  })
                }
              />

              <Label>{labels.availableLabel}</Label>
            </div>

            {/* =================================================
                CAKE MESSAGE
                RESTAURANT ONLY
            ================================================= */}

            {!salonMode && schema.showCakeMessage && (
              <div className="grid grid-cols-1 gap-2">
                <label className="flex items-center gap-3 border rounded-lg p-3 cursor-pointer hover:bg-neutral-50">
                  <Switch
                    checked={f.allowCakeMessage}
                    onCheckedChange={(v) =>
                      setF({
                        ...f,
                        allowCakeMessage: v,
                      })
                    }
                  />

                  <div>
                    <div className="text-sm font-medium">Custom message</div>

                    <div className="text-xs text-muted-foreground">
                      Cake / card message field
                    </div>
                  </div>
                </label>
              </div>
            )}

            {/* =================================================
                VARIANTS
            ================================================= */}

            {schema.showVariants && (
              <div className="border rounded-lg p-3">
                <Label className="text-sm">{labels.variantTitle}</Label>

                <div className="space-y-2 mt-2">
                  {(f.variants || []).map((v, vi) => (
                    <Card key={vi} className="p-3 bg-neutral-50/50">
                      <div className="text-sm font-medium mb-2">{v.name}</div>

                      <div className="space-y-1 pl-2 border-l-2 border-neutral-200">
                        {(v.options || []).map((o, oi) => (
                          <div key={oi} className="flex gap-2 items-center">
                            <div className="flex-1 text-sm">{o.label}</div>

                            <span className="text-xs text-muted-foreground">
                              +₹
                            </span>

                            <Input
                              type="number"
                              value={
                                oi === 0
                                  ? f.discountPrice || f.price
                                  : o.priceDelta
                              }
                              min="0"
                              maxLength={5}
                              onChange={(e) =>
                                updateVariantOption(vi, oi, {
                                  priceDelta: e.target.value,
                                })
                              }
                              className="w-24 h-8 text-sm"
                              disabled={oi === 0}
                            />
                          </div>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>

                <p className="text-xs text-muted-foreground mt-2">
                  {labels.variantDescription}
                </p>
              </div>
            )}

            {/* =================================================
                ADDONS
            ================================================= */}

            {schema.showAddons && (
              <div className="border rounded-lg p-3">
                <Label className="text-sm">{labels.addonTitle}</Label>

                <div className="space-y-1.5 mt-2">
                  {(f.addons || []).map((a, i) => (
                    <div key={i} className="flex gap-2 items-center">
                      <div className="flex-1 text-sm">{a.name}</div>

                      <span className="text-xs text-muted-foreground">₹</span>

                      <Input
                        type="number"
                        value={a.price}
                        maxLength={5}
                        onChange={(e) =>
                          updateAddon(i, {
                            price: e.target.value,
                          })
                        }
                        className="w-24 h-8 text-sm"
                      />
                    </div>
                  ))}
                </div>

                <p className="text-xs text-muted-foreground mt-2">
                  {labels.addonDescription}
                </p>
              </div>
            )}

            {/* =================================================
                SAVE
            ================================================= */}

            <Button
              onClick={save}
              className="w-full h-11 mt-2"
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />

                  {uploadingImage
                    ? `Saving & uploading images...`
                    : "Saving..."}
                </>
              ) : editing ? (
                `Save changes`
              ) : (
                labels.addItem
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* =========================================================
   PRODUCT / SERVICE ROW
========================================================= */

function ProductRow({ p, onEdit, onDelete, salonMode }) {
  return (
    <motion.div
      layout
      initial={{
        opacity: 0,
        y: 6,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      exit={{
        opacity: 0,
        scale: 0.98,
      }}
    >
      <Card className="p-3 flex items-center gap-3 hover:shadow-sm transition">
        <img
          src={p.images?.[0]}
          onError={(e) => (e.currentTarget.style.opacity = "0.3")}
          className="h-14 w-14 rounded-lg object-cover bg-neutral-100 shrink-0"
          alt={p.name || (salonMode ? "Service" : "Product")}
        />

        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm truncate">{p.name}</div>

          <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
            <span className="font-medium text-neutral-800">
              {inr(p.discountPrice || p.price)}
            </span>

            {p.discountPrice && (
              <span className="line-through text-neutral-400">
                {inr(p.price)}
              </span>
            )}

            {p.available === false && (
              <span className="text-red-500">· unavailable</span>
            )}

            {p.stockQty !== null && p.stockQty !== undefined && (
              <span
                className={
                  Number(p.stockQty) <= 0
                    ? "text-red-500"
                    : Number(p.stockQty) <= 3
                      ? "text-amber-600"
                      : ""
                }
              >
                {Number(p.stockQty) <= 0
                  ? "· out of stock"
                  : `· ${p.stockQty} in stock`}
              </span>
            )}

            {p.variants?.length > 0 && (
              <span>
                · {p.variants.length} variant
                {p.variants.length !== 1 ? "s" : ""}
              </span>
            )}

            {p.addons?.length > 0 && (
              <span>
                · {p.addons.length} add-on
                {p.addons.length !== 1 ? "s" : ""}
              </span>
            )}

            {p.images?.length > 0 && (
              <span>
                · {p.images.length} image
                {p.images.length !== 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>

        <Button size="icon" variant="ghost" onClick={() => onEdit(p)}>
          <Edit className="h-3.5 w-3.5" />
        </Button>

        <Button size="icon" variant="ghost" onClick={() => onDelete(p)}>
          <Trash2 className="h-3.5 w-3.5 text-red-500" />
        </Button>
      </Card>
    </motion.div>
  );
}

/* =========================================================
   PAGE
========================================================= */

export default function BusinessProducts() {
  return (
    <Suspense
      fallback={
        <div className="p-10 text-center text-muted-foreground">Loading...</div>
      }
    >
      <ProductsInner />
    </Suspense>
  );
}
