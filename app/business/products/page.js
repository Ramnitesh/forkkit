"use client";

import { useEffect, useState, useMemo, useRef, Suspense } from "react";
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
import { createId } from "@/lib/id";
import {
  syncVariantsFromCategory,
  syncAddonsFromCategory,
} from "@/lib/product-sync";
import {
  generateVariantCombinations,
  MAX_VARIANT_COMBINATIONS,
  MAX_VARIANT_GROUPS,
  sanitizeVariantCombinations,
  resolveVariantPricingMode,
  syncVariantCombinations,
  validateVariantCombinations,
  variantCombinationCount,
  variantCombinationLabel,
  VARIANT_COMBINATION_WARNING_THRESHOLD,
} from "@/lib/variant-combinations";
import {
  featureDetailsHref,
  featureUpgradeHref,
  nextCatalogFeatureKey,
} from "@/lib/feature-upgrade";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Modal from "@/components/ui/modal";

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
  Copy,
  X,
  Check,
  ChevronDown,
  ListFilter,
  Sparkles,
  Upload,
  Loader2,
  Crown,
  ArrowUpRight,
  Barcode,
  RefreshCw,
  Printer,
  QrCode,
  Tag,
  Package,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  IndianRupee,
  ScanLine,
  Minus,
  Settings,
  Camera,
  Keyboard,
  Layers,
  Lock,
} from "lucide-react";

import { toast } from "sonner";
import { useOutletStore } from "@/lib/outlet-context";
import { isServiceTemplate, normalizeProductValue } from "@/lib/product-types";
import { resolveProductLabel } from "@/lib/storefront-settings";
import { resolveProductMessage } from "@/lib/product-message";
import { ProductLabelMarker } from "@/components/slug/common/product-label";
import StatCard from "@/components/business/stat-card";

/* =========================================================
   PLAN LIMITS
========================================================= */

const FREE_PRODUCT_LIMIT = 10;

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
  if (!tenant) return false;

  /* Use the catalog entitlement delivered from the server; fall back
   * to the legacy storefrontPro check for tenants that have not yet
   * received the new payload shape.
   */
  if (
    tenant.catalogEntitlement &&
    typeof tenant.catalogEntitlement.tier === "string"
  ) {
    return tenant.catalogEntitlement.tier === "free";
  }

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

   Resolved from the server-side catalog entitlement (active
   features). A null productLimit means unlimited; a missing
   entitlement means the free tier.
========================================================= */

function getProductLimit(tenant) {
  const entitlement = tenant?.catalogEntitlement;

  if (!entitlement) return FREE_PRODUCT_LIMIT;

  const limit = entitlement.productLimit;

  return limit === null || limit === undefined ? Infinity : limit;
}

/* =========================================================
   IMAGE LIMIT
========================================================= */

function getImageLimit(tenant) {
  const entitlement = tenant?.catalogEntitlement;

  if (!entitlement) return FREE_IMAGE_LIMIT;

  const limit = entitlement.imageLimit;

  return limit === null || limit === undefined ? PAID_IMAGE_LIMIT : limit;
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
  variantCombinations: [],
  variantPricingMode: "options",
  addons: [],
  allowCakeMessage: false,
  /*
   * Optional retail stock. Empty string means "not tracked" so the field
   * stays blank for food and services; a number (including 0) turns on the
   * out-of-stock state on the storefront.
   */
  stockQty: "",
  barcode: "",
  manufacturingDate: "",
  expiryDate: "",
  labelConfig: {
    format: "50 × 25 mm",
    showName: true,
    showPrice: true,
    showStock: false,
    showManufacturingDate: false,
    showExpiryDate: false,
  },
};

const eanCheckDigit = (value) => {
  const digits = String(value)
    .replace(/\D/g, "")
    .slice(0, 12)
    .padStart(12, "0");
  const sum = [...digits].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
    0,
  );
  return `${digits}${(10 - (sum % 10)) % 10}`;
};

/* EAN-13 needs a check digit. Crypto makes repeated clicks genuinely unique,
   while the time/counter fallback still works in older embedded browsers. */
const createBarcode = () => {
  const entropy =
    typeof crypto !== "undefined" && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint32Array(1))[0]
      : Date.now() + Math.floor(Math.random() * 1000000);
  return eanCheckDigit(`890${String(entropy).padStart(9, "0").slice(-9)}`);
};

/* Old products may not have a stored barcode. Give them a stable, unique
   EAN preview/print value instead of printing the same fallback everywhere. */
const barcodeFor = (product) => {
  if (product?.barcode) return eanCheckDigit(product.barcode);
  const seed = String(product?.id || product?.name || "product");
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return eanCheckDigit(`890${String(hash).padStart(9, "0").slice(-9)}`);
};

const EAN_L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const EAN_G = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];
const EAN_R = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
];
const EAN_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

const eanBarcodeData = (value) => {
  const code = eanCheckDigit(value || "890000000000");
  const bits = `101${[...code.slice(1, 7)].map((digit, index) => (EAN_PARITY[Number(code[0])][index] === "L" ? EAN_L : EAN_G)[Number(digit)]).join("")}01010${[...code.slice(7)].map((digit) => EAN_R[Number(digit)]).join("")}101`;
  const guard = new Set([0, 1, 2, 45, 46, 47, 48, 49, 50, 92, 93, 94]);
  return { code, bits, guard };
};

const eanBarcodeMarkup = (value) => {
  const { code, bits, guard } = eanBarcodeData(value);
  return `<svg viewBox="-10 0 115 48" role="img" aria-label="EAN-13 barcode ${code}" preserveAspectRatio="none" shape-rendering="crispEdges"><rect x="-10" width="115" height="48" fill="white"/>${[...bits].map((bit, index) => (bit === "1" ? `<rect x="${index}" y="0" width="1" height="${guard.has(index) ? 39 : 34}" fill="currentColor"/>` : "")).join("")}<text x="47.5" y="46" text-anchor="middle" font-size="7" letter-spacing="2" fill="currentColor">${code}</text></svg>`;
};

function EanBarcode({ value, className = "", compact = false }) {
  const { code, bits, guard } = eanBarcodeData(value);
  return (
    <svg
      viewBox="-10 0 115 48"
      role="img"
      aria-label={`EAN-13 barcode ${code}`}
      className={`w-full ${className}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
    >
      <rect x="-10" width="115" height="48" fill="white" />
      {[...bits].map((bit, index) =>
        bit === "1" ? (
          <rect
            key={index}
            x={index}
            y="0"
            width="1"
            height={guard.has(index) ? 39 : 34}
            fill="currentColor"
          />
        ) : null,
      )}
      {!compact && (
        <text
          x="47.5"
          y="46"
          textAnchor="middle"
          fontSize="7"
          letterSpacing="2"
          fill="currentColor"
        >
          {code}
        </text>
      )}
    </svg>
  );
}

const labelPreviewWidth = (format) => {
  const [width = 50] = String(format).match(/\d+/g)?.map(Number) || [];
  return Math.min(280, Math.max(150, width * 4));
};

const labelPreviewHeight = (format) => {
  const [, height = 25] = String(format).match(/\d+/g)?.map(Number) || [];
  return Math.min(180, Math.max(80, height * 4));
};

const labelDimensions = (format) => {
  const [width = 50, height = 25] =
    String(format).match(/\d+/g)?.map(Number) || [];
  return `${width} mm × ${height} mm`;
};

const isCompactLabel = (format) => {
  const [, height = 25] = String(format).match(/\d+/g)?.map(Number) || [];
  return height <= 25;
};

const normalizeCode = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/*
 * The catalog stores a barcode but not a separate SKU column. Derive a
 * stable, readable SKU for display/printing from the category + product
 * name + record id so staff still get a consistent human code on labels.
 */
const skuFor = (product, categories = []) => {
  if (!product) return "SKU-0000";

  const cat = categories.find((c) => c.id === product.categoryId);

  const prefix =
    (cat?.name || "SKU")
      .replace(/[^a-zA-Z]/g, "")
      .slice(0, 3)
      .toUpperCase()
      .padEnd(3, "X") || "SKU";

  const name =
    (product.name || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 4)
      .toUpperCase()
      .padEnd(4, "0") || "ITEM";

  const tail =
    String(product.id || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(-2)
      .toUpperCase()
      .padStart(2, "0") || "00";

  return `${prefix}-${name}-${tail}`;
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
    showExpiryDates: !!cat?.customFlags?.hasExpiryDate,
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
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(1);
  const [expandedCats, setExpandedCats] = useState({});
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryQuery, setCategoryQuery] = useState("");
  const categoryMenuRef = useRef(null);

  useEffect(() => {
    if (!categoryOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!categoryMenuRef.current?.contains(event.target)) {
        setCategoryOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [categoryOpen]);

  const toggleCategory = (id) => {
    setSelectedCategories((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  };

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [matrixUndoSnapshot, setMatrixUndoSnapshot] = useState(null);
  const [printMenuOpen, setPrintMenuOpen] = useState(false);
  const [labelCustomizerOpen, setLabelCustomizerOpen] = useState(false);
  const [labelFormat, setLabelFormat] = useState("50 × 25 mm");
  const [labelQuantity, setLabelQuantity] = useState(14);
  const [printMedia, setPrintMedia] = useState("sheet");
  const [labelProduct, setLabelProduct] = useState(null);
  const [labelProductSearch, setLabelProductSearch] = useState("");
  const [labelFields, setLabelFields] = useState({
    store: true,
    name: true,
    price: true,
    sku: true,
    barcode: true,
    manufacturingDate: false,
    expiryDate: false,
    diet: false,
  });
  const [batch, setBatch] = useState("");
  const [bestBefore, setBestBefore] = useState("");
  const [showLabelAdvanced, setShowLabelAdvanced] = useState(false);

  const [stockFilter, setStockFilter] = useState("all");
  const [barcodeFilter, setBarcodeFilter] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [cameraState, setCameraState] = useState("idle");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const [bulkStockOpen, setBulkStockOpen] = useState(false);
  const [bulkDraft, setBulkDraft] = useState({});
  const [bulkProductIds, setBulkProductIds] = useState([]);
  const [bulkPickerOpen, setBulkPickerOpen] = useState(false);
  const [bulkPickerQuery, setBulkPickerQuery] = useState("");
  const [adjustingId, setAdjustingId] = useState(null);

  const [f, setF] = useState(BLANK);
  const combinationPricingSelected =
    resolveVariantPricingMode(f) === "combinations";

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
  const hasProductBarcode =
    !isSalon &&
    Array.isArray(t?.enabledModules) &&
    t.enabledModules.includes("productBarcode");

  /*
   * Fallback to localStorage when tenant state has
   * not yet been populated.
   */
  const salonMode = isSalon;

  /*
   * Product label (Diet / Gender / custom): driven by the store's
   * resolved label from Settings → Store, so every business type gets
   * the field exactly when the label is enabled. See
   * lib/storefront-settings.js.
   */
  const productLabel = resolveProductLabel(t || {});

  /*
   * The optional product note customers see is named after the business
   * type (cake message, gift note, appointment note, ...). Keep the admin
   * toggle's description in sync with the storefront label.
   */
  const productMessage = resolveProductMessage(t || {});

  /*
   * Stock tracking. Only physical-goods businesses count inventory, so the
   * stock field appears for retail-style templates and stays hidden for food
   * (made to order) and salon (services). `stockQty` is left out of the
   * payload entirely elsewhere so it is never touched.
   */
  const stockMode = !salonMode;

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
          "Category-defined options; set a price delta per option.",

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
          "Category-defined options; set a price delta per option.",

        addonDescription:
          "Add-on names come from the category. You can override the price above.",
      };

  /* =========================================================
     PLAN INFORMATION
  ========================================================= */

  const freePlan = isFreePlan(t);

  const productLimit = getProductLimit(t);

  const productCountLabel = Number.isFinite(productLimit)
    ? `${items.length}/${productLimit}`
    : `${items.length} · unlimited`;

  const imageLimit = getImageLimit(t);

  const catalogUpgradeHref = featureUpgradeHref(
    nextCatalogFeatureKey(t?.catalogEntitlement?.featureKey),
  );

  /* Infinity means unlimited products. */
  const productLimitReached =
    Number.isFinite(productLimit) && items.length >= productLimit;

  /* =========================================================
     LOAD BUSINESS PROFILE + ENTITLEMENTS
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

        const meRes = await fetch("/api/business/me", {
          headers,
        });

        const meData = await meRes.json();

        const tenant = meData.tenant || meData.business || {};

        /*
         * /business/me already carries the server-derived catalog
         * entitlement and enabled modules. The plan/subscription overview
         * endpoint was removed in the feature-entitlements migration, so
         * there is nothing else to merge here.
         */
        const normalizedTenant = {
          ...tenant,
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
        setSelectedCategories([preCat]);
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

        variantCombinations: existing?.variantCombinations || [],

        addons: existing?.addons || [],

        allowCakeMessage: false,
      };
    }

    /*
     * Variants/addons are defined by the category. Rebuild them from the
     * category's current definitions, carrying over the product's own
     * price deltas/prices by label/name. New options appear, deleted
     * options drop away - historical orders keep their own snapshot.
     */
    const variants = syncVariantsFromCategory(
      existing?.variants,
      cat.customVariants,
    );
    const basePrice =
      Number(existing?.discountPrice) > 0 &&
      Number(existing?.discountPrice) < Number(existing?.price)
        ? Number(existing.discountPrice)
        : Number(existing?.price || 0);

    return {
      variants,
      variantCombinations: syncVariantCombinations(
        existing?.variantCombinations,
        variants,
        basePrice,
      ),

      addons: syncAddonsFromCategory(existing?.addons, cat.customAddons).map(
        (a) => ({ ...a, id: createId() }),
      ),

      allowCakeMessage: !!cat.customFlags?.allowCakeMessage,
    };
  };

  /* =========================================================
     CHECK WHETHER NEW ITEM IS ALLOWED
  ========================================================= */

  const canAddNewProduct = () => {
    if (Number.isFinite(productLimit) && items.length >= productLimit) {
      toast.error(
        `Your plan allows up to ${productLimit} ${labels.items.toLowerCase()}.`,
      );

      if (freePlan) {
        toast.info("Enable a catalog feature to add more.");

        router.push(catalogUpgradeHref);
      }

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

    setMatrixUndoSnapshot(null);

    const availableCats = loaded || cats;

    const catId =
      categoryId || selectedCategories[0] || availableCats[0]?.id || "";

    const tpl = applyCategoryTemplate(catId, availableCats);

    setEditing(null);

    setPendingDeletedImages([]);

    setPendingImageFiles([]);

    setPendingImagePreviews([]);

    setF({
      ...BLANK,
      categoryId: catId,
      diet: productLabel.kind === "gender" ? "unisex" : "veg",
      ...tpl,
    });

    setOpen(true);
  };

  const openNewRef = useRef(openNewInCat);
  openNewRef.current = openNewInCat;

  useEffect(() => {
    const action = {
      label: salonMode ? "New Service" : "New Product",
      onClick: () => openNewRef.current(),
      disabled: !t || loading,
    };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(
      new CustomEvent("forkkit:header-action", { detail: action }),
    );

    return () => {
      if (window.__forkkitHeaderAction === action) {
        window.__forkkitHeaderAction = null;
      }
      window.dispatchEvent(
        new CustomEvent("forkkit:header-action", { detail: null }),
      );
    };
  }, [salonMode, t, loading]);

  /* =========================================================
     EDIT ITEM
  ========================================================= */

  const openEdit = (p) => {
    setMatrixUndoSnapshot(null);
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
       * Coerce to the store's current value set, so a stale value from
       * before a business type change still preselects a button
       * (veg -> Unisex under a gender label, and vice versa).
       */
      diet: normalizeProductValue(p.diet, productLabel.kind),

      /*
       * Reflect the category's current variants/addons, carrying over
       * this product's price deltas and addon prices. A variant/option
       * removed from the category can therefore never be re-saved.
       */
      ...applyCategoryTemplate(p.categoryId, cats, p),

      variantPricingMode: resolveVariantPricingMode(p),

      /* Per-product choice, seeded from the category at creation. */
      allowCakeMessage: !!p.allowCakeMessage,

      /* Blank means untracked; 0 is a real, meaningful count. */
      stockQty:
        p.stockQty === null || p.stockQty === undefined
          ? ""
          : String(p.stockQty),
      barcode: p.barcode || "",
      manufacturingDate: p.manufacturingDate
        ? String(p.manufacturingDate).slice(0, 10)
        : "",
      expiryDate: p.expiryDate ? String(p.expiryDate).slice(0, 10) : "",
      labelConfig: { ...BLANK.labelConfig, ...(p.labelConfig || {}) },
    });

    setOpen(true);
  };

  const openCopy = (p) => {
    if (!canAddNewProduct()) {
      return;
    }

    setMatrixUndoSnapshot(null);
    // Prefill a new product from an existing one; keep editing null so save creates.
    setEditing(null);

    setPendingDeletedImages([]);
    setPendingImageFiles([]);
    setPendingImagePreviews([]);

    setF({
      name: `${String(p.name || "").trim()} (Copy)`,
      description: p.description || "",
      categoryId: p.categoryId,
      price: p.price,
      discountPrice: p.discountPrice || "",
      images: (p.images || []).join(","),
      available: p.available !== false,
      badges: normalizeBadges(p.badges).join(", "),
      diet: normalizeProductValue(p.diet, productLabel.kind),
      ...applyCategoryTemplate(p.categoryId, cats, p),
      variantPricingMode: resolveVariantPricingMode(p),
      allowCakeMessage: !!p.allowCakeMessage,
      stockQty:
        p.stockQty === null || p.stockQty === undefined
          ? ""
          : String(p.stockQty),
      // Barcodes identify a physical item; a copied product should get its own.
      barcode: "",
      manufacturingDate: p.manufacturingDate
        ? String(p.manufacturingDate).slice(0, 10)
        : "",
      expiryDate: p.expiryDate ? String(p.expiryDate).slice(0, 10) : "",
      labelConfig: { ...BLANK.labelConfig, ...(p.labelConfig || {}) },
    });

    setOpen(true);
  };

  /* =========================================================
     CATEGORY CHANGE
  ========================================================= */

  const onCategoryChange = (newCatId) => {
    setMatrixUndoSnapshot(null);
    const cat = cats.find((c) => c.id === newCatId);

    if (!cat) {
      setF({
        ...f,
        categoryId: newCatId,
      });

      return;
    }

    const tpl = applyCategoryTemplate(newCatId, cats, f);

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
        toast.info("Enable a catalog feature to add more images per item.");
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
            id: v.id,
            name: v.name?.trim(),

            options: (v.options || [])
              .map((o, oi) => ({
                id: o.id,
                label: o.label?.trim(),

                priceDelta: oi === 0 ? 0 : Number(o.priceDelta) || 0,
              }))
              .filter((o) => o.label),
          }))
          .filter((v) => v.name && v.options.length)
      : [];

    if (variants.length > MAX_VARIANT_GROUPS) {
      return toast.error(
        `Use no more than ${MAX_VARIANT_GROUPS} variant groups.`,
      );
    }

    const variantCombinations = sanitizeVariantCombinations(
      f.variantCombinations,
      variants,
    );
    const variantPricingMode = resolveVariantPricingMode(f);

    if (
      variantPricingMode === "combinations" &&
      variantCombinations.length === 0
    ) {
      return toast.error(
        "Generate the combination pricing matrix before saving.",
      );
    }

    const combinationValidation =
      variantPricingMode === "combinations"
        ? validateVariantCombinations(variantCombinations, variants)
        : { valid: true };

    if (!combinationValidation.valid) {
      return toast.error(combinationValidation.error);
    }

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
       * Value set follows the label kind; the server normalises again
       * against the tenant's resolved label.
       */
      diet: f.diet || (productLabel.kind === "gender" ? "unisex" : "veg"),

      variants,

      variantCombinations,

      variantPricingMode,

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

      /* Every new product receives a real, unique EAN if staff leave the
         field blank; this prevents labels from sharing a placeholder code. */
      ...(hasProductBarcode
        ? { barcode: f.barcode.trim() || createBarcode() }
        : {}),
      manufacturingDate: s.showExpiryDates ? f.manufacturingDate || null : null,
      expiryDate: s.showExpiryDates ? f.expiryDate || null : null,
      ...(hasProductBarcode ? { labelConfig: f.labelConfig } : {}),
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
              "Plan limit reached. Enable a catalog feature to add more.",
          );

          router.push(catalogUpgradeHref);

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

      setMatrixUndoSnapshot(null);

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

  const stopCamera = () => {
    if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
    scanTimerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraState("idle");
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error(
        "This browser does not support camera scanning. Use a scanner or enter the code.",
      );
      return;
    }
    if (!("BarcodeDetector" in window)) {
      toast.error(
        "Camera barcode scanning is not supported in this browser. Use Chrome/Edge or enter the code.",
      );
      return;
    }
    try {
      setCameraState("starting");
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      if (scannerRequestRef.current !== requestId) return;
      const { Html5Qrcode, Html5QrcodeSupportedFormats } =
        await import("html5-qrcode");
      if (scannerRequestRef.current !== requestId) return;
      let cameras = [];
      try {
        cameras = await Html5Qrcode.getCameras();
      } catch (error) {
        console.warn(
          "Could not enumerate cameras; trying browser camera selection.",
          error,
        );
      }
      if (scannerRequestRef.current !== requestId) return;
      const rearCamera = cameras.find((camera) =>
        /back|rear|environment|world/i.test(camera.label),
      );
      const cameraSources = [
        { facingMode: "environment" },
        ...(rearCamera ? [rearCamera.id] : []),
        { facingMode: "user" },
        ...cameras
          .filter((camera) => camera.id !== rearCamera?.id)
          .map((camera) => camera.id),
      ];
      const scannerConfig = {
        fps: 10,
        qrbox: (viewfinderWidth, viewfinderHeight) => ({
          width: Math.min(280, Math.floor(viewfinderWidth * 0.9)),
          height: Math.min(120, Math.floor(viewfinderHeight * 0.75)),
        }),
        aspectRatio: 1.777,
      };
      let lastCameraError;

      for (const cameraSource of cameraSources) {
        if (scannerRequestRef.current !== requestId) return;
        const currentScanner = new Html5Qrcode("product-barcode-reader", {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
        });
        scanner = currentScanner;
        scannerRef.current = currentScanner;

        try {
          await currentScanner.start(
            cameraSource,
            scannerConfig,
            (decodedText) => {
              if (scannerRef.current !== currentScanner) return;
              setScanInput(decodedText);
              void stopCamera();
              toast.success("Barcode detected");
            },
            () => {},
          );
          break;
        } catch (error) {
          lastCameraError = error;
          if (scannerRef.current === currentScanner) scannerRef.current = null;
          try {
            if (currentScanner.isScanning) await currentScanner.stop();
            currentScanner.clear();
          } catch (cleanupError) {
            console.error("Barcode scanner retry cleanup error:", cleanupError);
          }
          scanner = null;
        }
      }
      if (!scanner)
        throw lastCameraError || new Error("No camera is available.");
      if (
        scannerRef.current !== scanner ||
        scannerRequestRef.current !== requestId
      ) {
        if (scanner.isScanning) await scanner.stop();
        scanner.clear();
        return;
      }
      const detector = new window.BarcodeDetector({
        formats: [
          "ean_13",
          "ean_8",
          "code_128",
          "code_39",
          "upc_a",
          "upc_e",
          "qr_code",
        ],
      });
      setCameraState("active");
      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const results = await detector.detect(videoRef.current);
          if (results[0]?.rawValue) {
            setScanInput(results[0].rawValue);
            stopCamera();
            toast.success("Barcode detected");
          }
        } catch {
          /* A blurred frame is normal; keep scanning. */
        }
      }, 350);
    } catch (error) {
      stopCamera();
      toast.error(
        error?.name === "NotAllowedError"
          ? "Camera access was denied. Allow camera permission and try again."
          : "Could not start the camera. Check that it is not in use by another app.",
      );
    }
  };

  useEffect(() => () => stopCamera(), []);

  const openLabelCustomizer = (product = null, format = labelFormat) => {
    if (!hasProductBarcode) return;
    const selectedProduct = product || items[0] || null;
    setLabelProduct(selectedProduct);
    setLabelProductSearch("");
    setLabelFormat(format);
    if (selectedProduct?.labelConfig) {
      setLabelFields((fields) => ({
        ...fields,
        name: selectedProduct.labelConfig.showName !== false,
        price: selectedProduct.labelConfig.showPrice !== false,
        manufacturingDate: !!selectedProduct.labelConfig.showManufacturingDate,
        expiryDate: !!selectedProduct.labelConfig.showExpiryDate,
      }));
    }
    setLabelCustomizerOpen(true);
  };

  const selectLabelProduct = (product) => {
    if (!product) return;
    setLabelProduct(product);
    setLabelFields((fields) => ({
      ...fields,
      name: product.labelConfig?.showName !== false,
      price: product.labelConfig?.showPrice !== false,
      manufacturingDate: !!product.labelConfig?.showManufacturingDate,
      expiryDate: !!product.labelConfig?.showExpiryDate,
    }));
  };

  const printLabels = () => {
    const product = labelProduct || items[0];
    if (!product) return toast.error("Add a product before printing labels");
    const barcode = barcodeFor(product);
    const [labelWidth = "50", labelHeight = "25"] =
      String(labelFormat).match(/\d+/g) || [];
    const compactPrint = Number(labelHeight) <= 25;
    const thermalRollHeight = Math.max(
      Number(labelHeight) * labelQuantity,
      Number(labelHeight),
    );
    const mediaCss =
      printMedia === "thermal"
        ? `@page{size:${labelWidth}mm ${thermalRollHeight}mm;margin:0}body{margin:0}.sheet{display:flex;flex-direction:column;width:${labelWidth}mm}.label{margin:0;page-break-after:auto}`
        : `@page{size:A4 portrait;margin:8mm}.sheet{display:grid;grid-template-columns:repeat(auto-fill,${labelWidth}mm);grid-auto-rows:${labelHeight}mm;gap:2mm;align-content:start}`;
    const escapeHtml = (value) =>
      String(value ?? "").replace(
        /[&<>"']/g,
        (character) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[character],
      );
    const printLabel = `<section class="label">
      <header>
        <strong>${escapeHtml(labelFields.store ? t?.name || "YOUR STORE" : "PRODUCT LABEL")}</strong>
        ${labelFields.sku ? `<small class="sku">SKU: ${escapeHtml(skuFor(product, cats))}</small>` : ""}
      </header>
      <div class="product-row">
        <div class="product-info">
          ${labelFields.name ? `<span class="product-name">${escapeHtml(product.name || "Sample Product")}</span>` : ""}
          ${labelFields.diet ? `<span class="diet">${product.diet === "nonveg" ? "Non-vegetarian" : "Vegetarian"}</span>` : ""}
        </div>
        ${labelFields.price ? `<strong class="price">${escapeHtml(inr(product.discountPrice || product.price || items[0]?.discountPrice || items[0]?.price || 199))}</strong>` : ""}
      </div>
      ${labelFields.barcode ? `<div class="barcode">${eanBarcodeMarkup(barcode)}</div>` : ""}
      ${
        labelFields.manufacturingDate || labelFields.expiryDate
          ? `<footer>
        ${labelFields.manufacturingDate ? `<span class="manufacturing-date">MFG: ${escapeHtml(product.manufacturingDate || "—")}</span>` : ""}
        ${labelFields.expiryDate ? `<span class="expiry-date">EXP: ${escapeHtml(product.expiryDate || "—")}</span>` : ""}
      </footer>`
          : ""
      }
    </section>`;
    const popup = window.open(
      "",
      "product-label-print",
      "width=900,height=700",
    );
    if (!popup)
      return toast.error(
        "Print window was blocked. Please allow pop-ups for this site and try again.",
      );
    popup.opener = null;
    popup.document.open();
    popup.document.write(`<html><head><title>Product labels</title><style>
      *{box-sizing:border-box}
      body{margin:0;font-family:Arial,sans-serif;color:#111}
      .label{display:flex;flex-direction:column;position:relative;width:${labelWidth}mm;height:${labelHeight}mm;overflow:hidden;padding:1.5mm;border:.5mm solid #d1d5db;background:#fff;font-size:2mm;line-height:1.2;break-inside:avoid;page-break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .label header,.label footer,.product-row{display:flex;align-items:center;justify-content:space-between;gap:1mm;min-width:0}
      .label header{border-bottom:.25mm solid #d1d5db;padding-bottom:1mm}
      .label header strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:2mm;font-weight:900;letter-spacing:.025em;text-transform:uppercase}
      .label .sku{flex-shrink:0;color:#9ca3af;font-family:monospace;font-size:1.75mm}
      .product-row{align-items:flex-start;margin-top:1mm}
      .product-info{display:flex;flex:1;flex-direction:column;min-width:0}
      .product-name,.diet{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .product-name{font-size:2.25mm;font-weight:700}
      .diet{color:#737373;font-size:1.75mm}
      .price{flex-shrink:0;text-align:right;font-size:2.25mm;font-weight:900;white-space:nowrap}
      .barcode{margin:.5mm 0;padding:.5mm 0;border-radius:1.5mm;background:#f9fafb;text-align:center}
      .barcode svg{display:block;width:100%;height:${compactPrint ? "8mm" : "9mm"};color:#111;shape-rendering:crispEdges}
      .label footer{margin-top:auto;border-top:.25mm solid #d1d5db;padding-top:1mm;font-size:1.75mm}
      .manufacturing-date{overflow:hidden;color:#737373;text-overflow:ellipsis;white-space:nowrap}
      .expiry-date{overflow:hidden;color:#e11d48;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
      ${mediaCss}
      @media screen{body{padding:12mm;background:#f5f5f5}.sheet{max-width:194mm;margin:auto;background:white;box-shadow:0 1px 6px #bbb}.label{box-shadow:0 1px 3px #ddd}}
      @media print{.label{border-color:#d1d5db}}
    </style></head><body><main class="sheet">${Array.from({ length: labelQuantity }, () => printLabel).join("")}</main></body></html>`);
    popup.document.close();
    window.setTimeout(() => {
      popup.focus();
      popup.print();
    }, 300);
    toast.success("Print dialog opened");
  };

  /* =========================================================
     VARIANT UPDATE
  ========================================================= */

  const updateVariantOption = (vi, oi, patch) => {
    setMatrixUndoSnapshot(null);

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

  const generatePriceMatrix = () => {
    const listPrice = Number(f.price || 0);
    const discountPrice = Number(f.discountPrice || 0);
    const basePrice =
      discountPrice > 0 && discountPrice < listPrice
        ? discountPrice
        : listPrice;
    const generated = generateVariantCombinations(
      f.variants,
      f.variantCombinations,
      basePrice,
    );

    if (!generated.combinations) {
      return toast.error(
        `Reduce the options to ${MAX_VARIANT_COMBINATIONS.toLocaleString()} combinations or fewer.`,
      );
    }

    const previousCombinations = f.variantCombinations || [];

    if (
      JSON.stringify(previousCombinations) ===
      JSON.stringify(generated.combinations)
    ) {
      setMatrixUndoSnapshot(null);
      return toast.info("The pricing matrix is already up to date.");
    }

    setMatrixUndoSnapshot({
      variants: (f.variants || []).map((variant) => ({
        ...variant,
        options: (variant.options || []).map((option) => ({ ...option })),
      })),
      variantCombinations: (f.variantCombinations || []).map((combination) => ({
        ...combination,
        optionIds: { ...combination.optionIds },
      })),
    });

    setF((current) => ({
      ...current,
      variantCombinations: generated.combinations,
    }));
    toast.success(
      `Pricing matrix regenerated with ${generated.count.toLocaleString()} combinations.`,
    );
  };

  const undoGeneratePriceMatrix = () => {
    if (!matrixUndoSnapshot) return;

    setF((current) => ({
      ...current,
      variants: matrixUndoSnapshot.variants,
      variantCombinations: matrixUndoSnapshot.variantCombinations,
    }));
    setMatrixUndoSnapshot(null);
    toast.success("Previous pricing matrix restored.");
  };

  const updateVariantCombination = (key, patch) => {
    setMatrixUndoSnapshot(null);

    setF((current) => ({
      ...current,
      variantCombinations: (current.variantCombinations || []).map(
        (combination) =>
          combination.key === key ? { ...combination, ...patch } : combination,
      ),
    }));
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
    <div className="w-full">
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

      {!salonMode && (
        <>
          <div className="mb-2 grid grid-cols-3 gap-2 sm:mb-3 sm:gap-3 lg:grid-cols-5">
            <button
              type="button"
              onClick={() =>
                setStockFilter((current) => (current === "in" ? "all" : "in"))
              }
              aria-pressed={stockFilter === "in"}
              className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <StatCard
                icon={CheckCircle2}
                labelTitle="In Stock"
                label={
                  <>
                    <span className="sm:hidden">In</span>
                    <span className="hidden sm:inline">In Stock</span>
                  </>
                }
                value={inStockProducts.length}
                className={`h-full transition-colors ${stockFilter === "in" ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
              />
            </button>
            <button
              type="button"
              onClick={() =>
                setStockFilter((current) => (current === "low" ? "all" : "low"))
              }
              aria-pressed={stockFilter === "low"}
              className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <StatCard
                icon={AlertTriangle}
                labelTitle="Low Stock"
                label={
                  <>
                    <span className="sm:hidden">Low</span>
                    <span className="hidden sm:inline">Low Stock</span>
                  </>
                }
                value={lowStockProducts.length}
                className={`h-full transition-colors ${stockFilter === "low" ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
              />
            </button>
            <button
              type="button"
              onClick={() =>
                setStockFilter((current) => (current === "out" ? "all" : "out"))
              }
              aria-pressed={stockFilter === "out"}
              className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <StatCard
                icon={XCircle}
                labelTitle="Out of Stock"
                label={
                  <>
                    <span className="sm:hidden">Out</span>
                    <span className="hidden sm:inline">Out of Stock</span>
                  </>
                }
                value={outOfStockProducts.length}
                className={`h-full transition-colors ${stockFilter === "out" ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
              />
            </button>
            <StatCard
              icon={IndianRupee}
              labelTitle="Inventory Value"
              label={
                <>
                  <span className="sm:hidden">Value</span>
                  <span className="hidden sm:inline">Inventory Value</span>
                </>
              }
              value={inr(
                items.reduce((sum, p) => {
                  const tracked =
                    p.stockQty !== null && p.stockQty !== undefined;

                  const qty = tracked ? Math.max(0, Number(p.stockQty)) : 1;

                  return sum + Number(p.discountPrice || p.price || 0) * qty;
                }, 0),
              )}
            />

            {hasProductBarcode ? (
              <button
                type="button"
                onClick={() => setBarcodeFilter((current) => !current)}
                aria-pressed={barcodeFilter}
                className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <StatCard
                  icon={Barcode}
                  labelTitle="Barcode added"
                  label={
                    <>
                      <span className="sm:hidden">Barcode</span>
                      <span className="hidden sm:inline">Barcode added</span>
                    </>
                  }
                  value={barcodeProductCount}
                  className={`h-full transition-colors ${barcodeFilter ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
                />
              </button>
            ) : (
              <Link
                href={featureDetailsHref("productBarcode")}
                title="See how Product Barcode helps"
                className="flex h-full min-h-[52px] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-amber-300 bg-amber-50 p-2.5 text-[8px] font-semibold text-amber-700 transition hover:border-amber-400 hover:bg-amber-100 sm:text-[9px]"
              >
                <span className="relative flex items-center justify-center">
                  <Barcode className="h-3.5 w-3.5 opacity-50" />
                  <Lock className="absolute -bottom-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-50" />
                </span>
                <span className="w-full truncate text-center">
                  Barcode added
                </span>
              </Link>
            )}
          </div>

          <div className="mb-2 flex flex-nowrap items-center gap-2 sm:mb-3 sm:justify-between">
            <div className="flex min-w-0 flex-1 items-center overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:overflow-visible">
              {[
                ["all", "All"],
                ["in", `In (${inStockProducts.length})`],
                ["low", `Low (${lowStockProducts.length})`],
                ["out", `Out (${outOfStockProducts.length})`],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setStockFilter(value);
                    if (value === "all") setBarcodeFilter(false);
                  }}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 text-[11px] transition-colors ${stockFilter === value ? "bg-white font-semibold text-neutral-800 shadow-sm" : "font-medium text-neutral-600 hover:text-neutral-900"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openBulkStock}
              className="h-9 shrink-0 whitespace-nowrap border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              <RefreshCw className="mr-1.5 hidden h-[15px] w-[15px] text-neutral-500 sm:block" />
              Bulk Stock Update
            </Button>
          </div>
        </>
      )}

      {/* =====================================================
          CATALOG LIMIT NOTICE
      ===================================================== */}

      {productLimitReached && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/5 via-white to-primary/5">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <Crown className="h-5 w-5 text-primary" />
              </div>

              <div>
                <p className="font-semibold text-orange-950">
                  {labels.items} limit reached
                </p>

                <p className="mt-1 text-sm text-orange-800">
                  You have reached the{" "}
                  <strong>
                    {items.length}/{productLimit}
                  </strong>{" "}
                  {labels.items.toLowerCase()} included in your current plan.
                </p>

                <p className="mt-1 text-xs text-primary">
                  Enable a catalog feature to add more{" "}
                  {labels.items.toLowerCase()} and images.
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

      <div className="mb-4 flex justify-end sm:mb-5">
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {!salonMode && hasProductBarcode && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 w-full rounded-xl sm:h-9 sm:w-auto"
                onClick={() => {
                  setScanInput("");
                  setScannerOpen(true);
                }}
              >
                <ScanLine className="mr-1.5 h-4 w-4 text-primary" />
                Scan
              </Button>
              <div className="relative">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-10 w-full rounded-xl sm:h-9 sm:w-auto"
                  onClick={() => setPrintMenuOpen((value) => !value)}
                >
                  <Printer className="mr-1.5 h-4 w-4 text-primary" />
                  Labels
                </Button>

                {printMenuOpen && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border bg-white py-2 shadow-xl sm:left-auto sm:right-0 sm:w-[22rem]">
                    <div className="flex items-center justify-between border-b px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      <span>Label formats</span>
                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[9px] text-neutral-600">
                        4 standard
                      </span>
                    </div>
                    {[
                      [
                        QrCode,
                        "Product Barcode Labels",
                        "50 x 25 mm",
                        "Item name, MRP, barcode, batch & expiry",
                        "bg-primary/5 text-primary",
                      ],
                      [
                        Tag,
                        "Shelf Edge Price Tags",
                        "70 x 35 mm",
                        "Large price, SKU, product specs & diet icon",
                        "bg-neutral-100 text-neutral-600",
                      ],
                      [
                        Package,
                        "Bakery / Deli Expiry Stickers",
                        "38 x 25 mm",
                        "Baked-on date, best before & allergen info",
                        "bg-rose-50 text-rose-600",
                      ],
                      [
                        ScanLine,
                        "QR Code / Dynamic Matrix",
                        "40 x 40 mm",
                        "Menu item link, ingredients & digital info",
                        "bg-emerald-50 text-emerald-600",
                      ],
                    ].map(([Icon, name, format, description, color]) => (
                      <button
                        key={name}
                        type="button"
                        className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition hover:bg-neutral-50"
                        onClick={() => {
                          setPrintMenuOpen(false);
                          openLabelCustomizer(null, format);
                        }}
                      >
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neutral-200/60 ${color}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-neutral-900">
                            {name}{" "}
                            <span className="ml-1 font-mono text-[10px] font-normal text-muted-foreground">
                              {format}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-tight text-muted-foreground">
                            {description}
                          </span>
                        </span>
                      </button>
                    ))}
                    <div className="mt-1 space-y-1 border-t bg-neutral-50/60 p-1.5">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between rounded-md px-2 py-2 text-xs font-medium text-neutral-700 hover:bg-white"
                        onClick={() => {
                          setPrintMenuOpen(false);
                          openLabelCustomizer();
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <Settings className="h-4 w-4 text-primary" />
                          Configure custom template
                        </span>
                        <span className="text-neutral-400">→</span>
                      </button>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between rounded-md px-2 py-2 text-xs font-medium text-neutral-700 hover:bg-white"
                        onClick={() => {
                          setPrintMenuOpen(false);
                          setLabelCustomizerOpen(true);
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <Printer className="h-4 w-4 text-neutral-500" />
                          Printer setup
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-emerald-600">
                          Connected
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================
          SEARCH
      ===================================================== */}

      <div className="mb-4 space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-400" />
            <Input
              value={q}
              maxLength={80}
              onChange={(e) => setQ(e.target.value)}
              placeholder={
                salonMode
                  ? labels.search
                  : hasProductBarcode
                    ? "Search name, SKU, barcode..."
                    : "Search by name or SKU..."
              }
              className={`h-11 pl-10 ${!salonMode && hasProductBarcode ? "pr-20 sm:pr-24" : "pr-16 sm:pr-20"}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !salonMode && hasProductBarcode) {
                  const match = scanMatch;
                  if (match) {
                    e.preventDefault();
                    openEdit(match);
                    setQ("");
                  }
                }
              }}
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="rounded px-1.5 py-0.5 text-[11px] text-neutral-400 hover:text-neutral-600"
                >
                  Clear
                </button>
              )}
              <span className="hidden rounded border border-neutral-200 bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 sm:inline-flex">
                ⌘K
              </span>
              {!salonMode && hasProductBarcode && (
                <button
                  type="button"
                  onClick={() => {
                    setScanInput("");
                    setScannerOpen(true);
                  }}
                  className="grid h-8 w-8 place-items-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-primary"
                  title="Scan barcode"
                >
                  <ScanLine className="h-[18px] w-[18px]" />
                </button>
              )}
            </div>
          </div>

          <div ref={categoryMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setCategoryOpen((open) => !open)}
              className="flex h-8 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-50"
              aria-expanded={categoryOpen}
            >
              <ListFilter className="h-3.5 w-3.5" />
              Categories
              {selectedCategories.length > 0 ? (
                <span className="rounded bg-primary/10 px-1 text-[9px] text-primary">
                  {selectedCategories.length}
                </span>
              ) : null}
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>

            {categoryOpen && (
              <div className="absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border border-border bg-card p-1 shadow-lg">
                <div className="relative p-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    autoFocus
                    value={categoryQuery}
                    onChange={(event) => setCategoryQuery(event.target.value)}
                    placeholder="Search categories"
                    className="h-8 pl-7 text-[11px]"
                  />
                </div>

                <div className="max-h-44 overflow-y-auto px-0.5 pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategories([])}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-foreground hover:bg-muted"
                  >
                    <span>All categories</span>
                    {selectedCategories.length === 0 ? (
                      <Check className="h-3 w-3 text-primary" />
                    ) : null}
                  </button>

                  {visibleCategories.length ? (
                    visibleCategories.map((category) => {
                      const checked = selectedCategories.includes(category.id);

                      return (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => toggleCategory(category.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] hover:bg-muted"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border"
                              }`}
                            >
                              {checked ? <Check className="h-2 w-2" /> : null}
                            </span>
                            <span className="truncate">
                              {category.icon} {category.name}
                            </span>
                          </span>
                          <span className="text-[9px] text-muted-foreground">
                            {countFor(category.id)}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="px-2 py-3 text-center text-[10px] text-muted-foreground">
                      No categories found
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-border px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategories([])}
                    className="text-[10px] font-semibold text-muted-foreground hover:text-foreground"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryOpen(false)}
                    className="rounded-md bg-primary px-2 py-1 text-[10px] font-bold text-primary-foreground"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Added {productCountLabel} {labels.items.toLowerCase()}
        </p>

        {selectedCategories.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 pt-1">
            <span className="mr-0.5 text-[10px] font-semibold text-muted-foreground">
              Selected categories
            </span>
            {selectedCategories.map((id) => {
              const category = cats.find((item) => item.id === id);

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggleCategory(id)}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
                >
                  <span>{category?.icon}</span>
                  {category?.name || "Category"}
                  <X className="h-2.5 w-2.5" />
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedCategories([])}
              className="text-[10px] font-semibold text-muted-foreground underline"
            >
              Clear all
            </button>
          </div>
        ) : null}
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
            <Button className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
              <Plus className="h-4 w-4 mr-2" />
              {labels.createCategory}
            </Button>
          </Link>
        </Card>
      ) : (
        <>
          {/* =================================================
              PRODUCT LIST
          ================================================= */}

          {selectedCategories.length === 0 ? (
            <div className="space-y-6">
              {cats.map((c) => {
                const catProducts = filtered.filter(
                  (p) => p.categoryId === c.id,
                );

                if (
                  catProducts.length === 0 &&
                  (q || (!salonMode && stockFilter !== "all"))
                ) {
                  return null;
                }

                const expanded = Boolean(expandedCats[c.id]);
                const shownCatProducts = expanded
                  ? catProducts
                  : catProducts.slice(0, 10);

                return (
                  <section key={c.id} className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="flex items-center gap-2 text-base font-bold md:text-lg">
                        <span className="text-xl">{c.icon}</span>
                        {c.name}
                        <span className="text-xs font-normal text-muted-foreground">
                          ({catProducts.length} item
                          {catProducts.length !== 1 ? "s" : ""})
                        </span>
                      </h2>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openNewInCat(c.id)}
                        disabled={!t || loading}
                        className="h-8"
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
                      <div className="grid gap-3">
                        <AnimatePresence>
                          {shownCatProducts.map((p) => (
                            <ProductRow
                              key={p.id}
                              p={p}
                              cats={cats}
                              onEdit={openEdit}
                              onCopy={openCopy}
                              onDelete={del}
                              salonMode={salonMode}
                              hasProductBarcode={hasProductBarcode}
                              stockMode={stockMode}
                              onAdjustStock={adjustStock}
                              onPrint={openLabelCustomizer}
                              adjusting={adjustingId === p.id}
                            />
                          ))}
                        </AnimatePresence>
                        {catProducts.length > 10 && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-8 w-fit"
                            onClick={() =>
                              setExpandedCats((prev) => ({
                                ...prev,
                                [c.id]: !prev[c.id],
                              }))
                            }
                          >
                            {expanded
                              ? "Show less"
                              : `Show more (${catProducts.length - shownCatProducts.length} more)`}
                          </Button>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-3">
              {filtered.length === 0 ? (
                <Card className="p-6 text-center text-sm text-muted-foreground border-dashed">
                  {labels.noItems}.{" "}
                  <button
                    onClick={() => openNewInCat(selectedCategories[0])}
                    className="underline"
                  >
                    {labels.addOne}
                  </button>
                </Card>
              ) : (
                <>
                  <AnimatePresence>
                    {pagedItems.map((p) => (
                      <ProductRow
                        key={p.id}
                        p={p}
                        cats={cats}
                        onEdit={openEdit}
                        onCopy={openCopy}
                        onDelete={del}
                        salonMode={salonMode}
                        hasProductBarcode={hasProductBarcode}
                        stockMode={stockMode}
                        onAdjustStock={adjustStock}
                        onPrint={openLabelCustomizer}
                        adjusting={adjustingId === p.id}
                      />
                    ))}
                  </AnimatePresence>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2">
                      <p className="text-xs text-muted-foreground">
                        Showing {(safePage - 1) * PAGE_SIZE + 1}-
                        {Math.min(safePage * PAGE_SIZE, filtered.length)} of{" "}
                        {filtered.length}
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-8"
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          disabled={safePage <= 1}
                        >
                          Prev
                        </Button>
                        <span className="text-xs font-medium text-foreground">
                          {safePage} / {totalPages}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-8"
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
                          disabled={safePage >= totalPages}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}

      {hasProductBarcode && (
        <Dialog
          open={labelCustomizerOpen}
          onOpenChange={setLabelCustomizerOpen}
        >
          <DialogContent className="w-[calc(100vw-1rem)] max-w-4xl overflow-hidden p-0 sm:w-full">
            <div className="flex items-center justify-between bg-neutral-900 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
                  <QrCode className="h-4 w-4" />
                </span>
                <div>
                  <DialogTitle className="text-base">
                    Label & Barcode Customizer
                  </DialogTitle>
                  <p className="text-[11px] text-white/70">
                    Design sticker layout, select fields and print directly to
                    thermal/A4.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid max-h-[75vh] gap-0 overflow-y-auto lg:grid-cols-[1.15fr_.85fr]">
              <div className="space-y-5 p-5 md:p-6">
                <div className="rounded-xl border bg-primary/[0.03] p-3">
                  <Label className="text-xs font-semibold">
                    Product to print
                  </Label>
                  <Input
                    value={labelProductSearch}
                    onChange={(e) => setLabelProductSearch(e.target.value)}
                    placeholder="Search by product name or barcode"
                    className="mt-1.5 h-9"
                  />
                  <select
                    value={labelProduct?.id || ""}
                    onChange={(e) =>
                      selectLabelProduct(
                        items.find(
                          (product) => String(product.id) === e.target.value,
                        ),
                      )
                    }
                    className="mt-2 h-10 w-full rounded-md border bg-white px-3 text-sm font-medium"
                  >
                    {items
                      .filter((product) =>
                        `${product.name} ${product.barcode || ""}`
                          .toLowerCase()
                          .includes(labelProductSearch.toLowerCase()),
                      )
                      .map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                          {product.barcode ? ` — ${product.barcode}` : ""}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
                      1. Label Preset
                    </p>
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-500">
                      Perforated Ready
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                      ["50 × 25 mm", "Standard"],
                      ["70 × 35 mm", "Shelf Edge"],
                      ["38 × 25 mm", "Bakery Fresh"],
                      ["40 × 40 mm", "QR Matrix"],
                    ].map(([format, name]) => (
                      <button
                        key={format}
                        type="button"
                        onClick={() => setLabelFormat(format)}
                        className={`rounded-lg border p-2.5 text-left transition ${labelFormat === format ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-neutral-50"}`}
                      >
                        <span className="block text-xs font-bold text-neutral-900">
                          {name}
                        </span>
                        <span className="mt-1 block font-mono text-[10px] text-muted-foreground">
                          {format}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
                      2. What to show
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setShowLabelAdvanced((visible) => !visible)
                      }
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      {showLabelAdvanced ? "Hide extras" : "More options"}
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                      ["name", "Product name"],
                      ["price", "Price"],
                      ["sku", "SKU"],
                      ["barcode", "Barcode"],
                      ["manufacturingDate", "Manufacturing date"],
                      ["expiryDate", "Expiry date"],
                      ...(showLabelAdvanced
                        ? [
                            ["store", "Store name"],
                            ["diet", "Veg / Non-Veg"],
                          ]
                        : []),
                    ].map(([key, field]) => (
                      <label
                        key={field}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${labelFields[key] ? "border-primary/30 bg-primary/5" : "bg-white hover:bg-neutral-50"}`}
                      >
                        <input
                          type="checkbox"
                          checked={labelFields[key]}
                          onChange={(e) =>
                            setLabelFields((fields) => ({
                              ...fields,
                              [key]: e.target.checked,
                            }))
                          }
                          className="accent-primary"
                        />
                        {field}
                      </label>
                    ))}
                  </div>
                  {(labelFields.manufacturingDate ||
                    labelFields.expiryDate) && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
                      <span className="font-semibold">
                        Dates on this label:
                      </span>{" "}
                      {labelFields.manufacturingDate && (
                        <span>
                          MFG {labelProduct?.manufacturingDate || "not set"}
                        </span>
                      )}
                      {labelFields.manufacturingDate &&
                        labelFields.expiryDate && (
                          <span className="mx-1.5 text-amber-400">•</span>
                        )}
                      {labelFields.expiryDate && (
                        <span>EXP {labelProduct?.expiryDate || "not set"}</span>
                      )}
                      {(!labelProduct?.manufacturingDate &&
                        labelFields.manufacturingDate) ||
                      (!labelProduct?.expiryDate && labelFields.expiryDate) ? (
                        <span className="ml-2 text-amber-700">
                          Add missing dates in Edit Product.
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
                      3. Printer type
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintMedia("sheet")}
                        className={`rounded-lg border p-2 text-left text-xs ${printMedia === "sheet" ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-white hover:bg-neutral-50"}`}
                      >
                        <span className="block font-bold">
                          A4 / big printer
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Many labels per sheet
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintMedia("thermal")}
                        className={`rounded-lg border p-2 text-left text-xs ${printMedia === "thermal" ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-white hover:bg-neutral-50"}`}
                      >
                        <span className="block font-bold">
                          Thermal / small printer
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Continuous label roll
                        </span>
                      </button>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
                      4. Number of labels
                    </p>
                    <div className="mt-3 flex items-center gap-3 rounded-xl border bg-white p-2">
                      <button
                        type="button"
                        onClick={() =>
                          setLabelQuantity((quantity) =>
                            Math.max(1, quantity - 1),
                          )
                        }
                        className="grid h-9 w-9 place-items-center rounded-lg border text-neutral-600 hover:bg-neutral-50"
                        aria-label="Decrease label quantity"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <div className="min-w-12 text-center">
                        <p className="text-lg font-bold leading-none">
                          {labelQuantity}
                        </p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          labels
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setLabelQuantity((quantity) =>
                            Math.min(999, quantity + 1),
                          )
                        }
                        className="grid h-9 w-9 place-items-center rounded-lg border text-neutral-600 hover:bg-neutral-50"
                        aria-label="Increase label quantity"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <div className="ml-auto text-right text-[11px] text-muted-foreground">
                        Ready for
                        <br />
                        <span className="font-semibold text-neutral-700">
                          browser print
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative border-t bg-gradient-to-b from-neutral-50 to-white p-6 md:border-l md:border-t-0">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
                    Live WYSIWYG Preview
                  </p>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {printMedia === "thermal" ? "Thermal sticker" : "A4 sheet"}
                  </span>
                </div>

                <div className="mt-5 flex justify-center">
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>Actual label size</span>
                      <span className="font-mono font-semibold text-neutral-700">
                        {labelDimensions(labelFormat)}
                      </span>
                    </div>
                    <div
                      className="relative flex flex-col overflow-hidden rounded-lg border-2 border-dashed border-neutral-300 bg-white p-1.5 shadow-sm"
                      style={{
                        width: `${labelPreviewWidth(labelFormat)}px`,
                        height: `${labelPreviewHeight(labelFormat)}px`,
                      }}
                    >
                      <div className="flex items-center justify-between gap-1 border-b pb-1">
                        <span className="truncate text-[8px] font-black uppercase tracking-wide text-neutral-900">
                          {labelFields.store
                            ? t?.name || "YOUR STORE"
                            : "PRODUCT LABEL"}
                        </span>
                        {labelFields.sku && (
                          <span className="shrink-0 text-[7px] font-mono text-neutral-400">
                            SKU: {skuFor(labelProduct || items[0] || {}, cats)}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          {labelFields.name && (
                            <p className="truncate text-[9px] font-bold text-neutral-900">
                              {labelProduct?.name ||
                                items[0]?.name ||
                                "Sample Product"}
                            </p>
                          )}
                          {labelFields.diet && (
                            <p className="text-[7px] text-neutral-500">
                              {labelProduct?.diet === "nonveg"
                                ? "Non-vegetarian"
                                : "Vegetarian"}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          {labelFields.price && (
                            <p className="text-[9px] font-black text-neutral-900">
                              {inr(
                                labelProduct?.discountPrice ||
                                  labelProduct?.price ||
                                  items[0]?.discountPrice ||
                                  items[0]?.price ||
                                  199,
                              )}
                            </p>
                          )}
                        </div>
                      </div>
                      {labelFields.barcode && (
                        <div className="my-0.5 rounded bg-neutral-50 py-0.5 text-center">
                          <EanBarcode
                            value={barcodeFor(labelProduct || items[0])}
                            className={`${isCompactLabel(labelFormat) ? "h-8" : "h-9"} text-neutral-900`}
                          />
                        </div>
                      )}
                      {(labelFields.manufacturingDate ||
                        labelFields.expiryDate) && (
                        <div className="mt-auto flex items-center justify-between gap-1 border-t pt-1 text-[7px]">
                          {labelFields.manufacturingDate && (
                            <span className="truncate font-mono text-neutral-500">
                              MFG: {labelProduct?.manufacturingDate || "—"}
                            </span>
                          )}
                          {labelFields.expiryDate && (
                            <span className="truncate font-semibold text-rose-600">
                              EXP: {labelProduct?.expiryDate || "—"}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="mt-2 text-center text-[9px] text-muted-foreground">
                      Preview scale: 4 px = 1 mm
                    </p>
                  </div>
                </div>

                <div className="mt-6 space-y-2 text-center">
                  <p className="text-[11px] font-semibold text-neutral-700">
                    {labelFormat} • Adhesive Label Stock
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {printMedia === "thermal"
                      ? "All labels print in one continuous roll. Choose Actual size / 100% scale in the print dialog."
                      : "Labels will be arranged across an A4 sheet."}
                  </p>
                </div>

                <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-[11px] font-medium text-emerald-700">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Zebra/TSC ready •{" "}
                    {labelQuantity} label{labelQuantity !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-neutral-50 px-6 py-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  localStorage.setItem(
                    "product-label-template",
                    JSON.stringify({
                      labelFormat,
                      labelFields,
                      batch,
                      bestBefore,
                    }),
                  );
                  toast.success("Default label template saved");
                }}
              >
                <Settings className="mr-1.5 h-3.5 w-3.5" />
                Save as Default Template
              </Button>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLabelCustomizerOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  onClick={printLabels}
                >
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Print {labelQuantity} Label{labelQuantity !== 1 ? "s" : ""}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* =====================================================
          PRODUCT / SERVICE DIALOG
      ===================================================== */}

      {/* BARCODE SCANNER */}
      {hasProductBarcode && (
        <Dialog
          open={scannerOpen}
          onOpenChange={(next) => {
            setScannerOpen(next);
            if (!next) stopCamera();
          }}
        >
          <DialogContent className="w-[calc(100vw-1rem)] max-w-md overflow-hidden p-0 sm:w-full">
            <div className="flex items-center justify-between bg-neutral-900 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
                  <ScanLine className="h-4 w-4" />
                </span>
                <div>
                  <DialogTitle className="text-base">
                    Barcode Scanner
                  </DialogTitle>
                  <p className="text-[11px] text-white/70">
                    Scan with device or enter barcode / SKU
                  </p>
                </div>
              </div>
            </div>
            <div className="space-y-4 p-5">
              <div className="relative overflow-hidden rounded-xl border bg-black">
                <div
                  id="product-barcode-reader"
                  className={`aspect-video w-full ${cameraState === "idle" ? "invisible" : ""}`}
                />
                {cameraState === "idle" && (
                  <div className="absolute inset-0 grid place-items-center bg-neutral-950 p-5 text-center text-white">
                    <div>
                      <Camera className="mx-auto h-7 w-7 text-white/60" />
                      <p className="mt-2 text-sm font-medium">
                        Scan with your camera
                      </p>
                      <p className="mt-1 text-xs text-white/60">
                        Point it at an EAN, UPC or Code 128 barcode.
                      </p>
                    </div>
                  </div>
                )}
                {cameraState === "starting" && (
                  <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-black/50 text-sm font-medium text-white">
                    Starting camera…
                  </div>
                )}
                <div className="relative z-20 flex justify-center bg-neutral-900 p-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={cameraState === "idle" ? startCamera : stopCamera}
                  >
                    {cameraState === "starting" ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {cameraState === "starting"
                      ? "Cancel"
                      : cameraState === "active"
                        ? "Stop camera"
                        : "Open camera"}
                  </Button>
                </div>
              </div>
              <Input
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan or enter barcode / SKU / product name"
                className="h-10 font-mono"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter" && scanMatch) {
                    e.preventDefault();
                    setScannerOpen(false);
                    openEdit(scanMatch);
                  }
                }}
              />
              {scanMatch ? (
                <div className="rounded-xl border p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{scanMatch.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {skuFor(scanMatch, cats)}{" "}
                        {scanMatch.barcode ? `• ${scanMatch.barcode}` : ""}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setScannerOpen(false);
                        openEdit(scanMatch);
                      }}
                    >
                      Open Product
                    </Button>
                  </div>
                </div>
              ) : scanInput.trim() ? (
                <p className="text-center text-sm text-muted-foreground">
                  No product found for this code
                </p>
              ) : (
                <div className="rounded-xl border border-dashed p-6 text-center">
                  <Camera className="mx-auto h-8 w-8 text-neutral-300" />
                  <p className="mt-2 text-sm font-medium">Ready to scan</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Use the camera, a USB scanner, or type manually
                  </p>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* BULK STOCK UPDATE */}
      <Dialog
        open={bulkStockOpen}
        onOpenChange={(value) => {
          setBulkStockOpen(value);

          if (!value) {
            setBulkPickerOpen(false);
            setBulkPickerQuery("");
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-1rem)] max-w-lg sm:w-full">
          <DialogHeader>
            <DialogTitle>Bulk Stock Update</DialogTitle>
            <p className="text-xs text-muted-foreground">
              {bulkProducts.length} product
              {bulkProducts.length !== 1 ? "s" : ""} selected. Add more products
              below, then set their new stock quantities.
            </p>
          </DialogHeader>

          <div className="max-h-[46vh] space-y-2 overflow-y-auto">
            {bulkProducts.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                No products selected. Use “Add more products” below to choose
                products.
              </p>
            ) : (
              bulkProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2 rounded-lg border p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {skuFor(p, cats)}
                    </p>
                  </div>

                  <Input
                    type="number"
                    min="0"
                    aria-label={`Stock quantity for ${p.name}`}
                    className="w-20 text-center sm:w-24"
                    value={bulkDraft[p.id] ?? String(p.stockQty ?? 0)}
                    onChange={(e) =>
                      setBulkDraft((draft) => ({
                        ...draft,
                        [p.id]: e.target.value,
                      }))
                    }
                  />

                  <button
                    type="button"
                    aria-label={`Remove ${p.name} from bulk update`}
                    className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => removeBulkProduct(p.id)}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {bulkProductIds.length < items.length ? (
            bulkPickerOpen ? (
              <div className="rounded-lg border p-2">
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    autoFocus
                    value={bulkPickerQuery}
                    onChange={(e) => setBulkPickerQuery(e.target.value)}
                    placeholder="Search products by name or SKU"
                    className="h-9 pl-8"
                  />
                </div>

                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {bulkPickerProducts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      No products found.
                    </p>
                  ) : (
                    bulkPickerProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addBulkProduct(p)}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
                      >
                        <span className="min-w-0 truncate text-xs font-medium">
                          {p.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {skuFor(p, cats)}
                        </span>
                      </button>
                    ))
                  )}
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  className="mt-2 w-full"
                  onClick={() => {
                    setBulkPickerOpen(false);
                    setBulkPickerQuery("");
                  }}
                >
                  Done adding
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="secondary"
                className="mt-2 w-full"
                onClick={() => setBulkPickerOpen(true)}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add more products ({items.length - bulkProductIds.length}{" "}
                available)
              </Button>
            )
          ) : (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              All products have been added.
            </p>
          )}

          <div className="mt-5 flex gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setBulkStockOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              className="flex-1"
              onClick={applyBulkStock}
            >
              Apply Changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Modal
        open={open}
        onClose={() => {
          if (uploadingImage) {
            return;
          }

          setMatrixUndoSnapshot(null);
          setOpen(false);
        }}
        closeDisabled={Boolean(uploadingImage)}
        maxWidth="max-w-2xl"
        title={editing ? `Edit ${labels.item.toLowerCase()}` : labels.newItem}
        onSave={save}
        saving={saving}
        saveLabel={editing ? "Save Changes" : labels.addItem}
        bodyClassName="space-y-4"
      >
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
                <div className="mt-2 text-xs text-primary bg-primary/5 rounded px-2 py-1 inline-flex items-center gap-1">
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
                Set to 0 to mark it out of stock. Leave blank to sell without a
                limit.
              </p>
            </div>
          )}

          {schema.showExpiryDates && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="mb-3">
                <Label>Product dates</Label>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {hasProductBarcode
                    ? "These dates will be available when printing the product label."
                    : "These dates are used for expiry tracking."}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Manufacturing date</Label>
                  <Input
                    type="date"
                    value={f.manufacturingDate}
                    onChange={(e) =>
                      setF({ ...f, manufacturingDate: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Expiry date</Label>
                  <Input
                    type="date"
                    min={f.manufacturingDate || undefined}
                    value={f.expiryDate}
                    onChange={(e) => setF({ ...f, expiryDate: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* =================================================
                BARCODE & PRINT LABEL
            ================================================= */}

          <div className="rounded-xl border bg-neutral-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Barcode className="h-4 w-4" />
                </span>
                <div>
                  <Label>Barcode & label</Label>
                  <p className="text-xs text-muted-foreground">
                    Search, scan and print this product identifier.
                  </p>
                </div>
              </div>
              {hasProductBarcode ? (
                <span className="rounded-full bg-white px-2 py-1 font-mono text-[10px] text-muted-foreground ring-1 ring-neutral-200">
                  {f.barcode ? "Ready to print" : "Optional"}
                </span>
              ) : (
                <Link
                  href={featureDetailsHref("productBarcode")}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-primary ring-1 ring-primary/20 transition hover:bg-primary/5"
                  title="See how Product Barcode helps"
                >
                  Enable barcode feature
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </Link>
              )}
            </div>

            {hasProductBarcode && (
              <>
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <div>
                    <Label className="text-xs">Barcode value</Label>
                    <Input
                      value={f.barcode}
                      maxLength={64}
                      placeholder="Enter barcode or generate one"
                      className="font-mono"
                      onChange={(e) => setF({ ...f, barcode: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="self-end border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    onClick={() => setF({ ...f, barcode: createBarcode() })}
                  >
                    <RefreshCw className="mr-2 h-3.5 w-3.5" />
                    Generate
                  </Button>
                </div>

                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  <div>
                    <Label className="text-xs">Label size</Label>
                    <select
                      value={f.labelConfig.format}
                      onChange={(e) =>
                        setF({
                          ...f,
                          labelConfig: {
                            ...f.labelConfig,
                            format: e.target.value,
                          },
                        })
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm"
                    >
                      <option>50 × 25 mm</option>
                      <option>38 × 25 mm</option>
                      <option>100 × 50 mm</option>
                    </select>
                  </div>
                  <div className="rounded-lg border bg-white px-3 py-2">
                    <EanBarcode
                      value={f.barcode}
                      className="h-12 text-neutral-900"
                    />
                    {(f.labelConfig.showManufacturingDate ||
                      f.labelConfig.showExpiryDate) && (
                      <div className="mt-1 flex justify-between border-t pt-1 font-mono text-[9px] text-neutral-500">
                        {f.labelConfig.showManufacturingDate && (
                          <span>MFG: {f.manufacturingDate || "—"}</span>
                        )}
                        {f.labelConfig.showExpiryDate && (
                          <span>EXP: {f.expiryDate || "—"}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
                  {[
                    ["showName", "Product name"],
                    ["showPrice", "Price"],
                    ["showStock", "Stock"],
                    ...(schema.showExpiryDates
                      ? [
                          ["showManufacturingDate", "Manufacturing date"],
                          ["showExpiryDate", "Expiry date"],
                        ]
                      : []),
                  ].map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-1.5"
                    >
                      <input
                        type="checkbox"
                        checked={!!f.labelConfig[key]}
                        onChange={(e) =>
                          setF({
                            ...f,
                            labelConfig: {
                              ...f.labelConfig,
                              [key]: e.target.checked,
                            },
                          })
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>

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

            <p
              className={`mt-0.5 text-[11px] ${freePlan ? "text-amber-600" : "text-muted-foreground"}`}
            >
              {freePlan ? (
                <Link
                  href={featureDetailsHref("catalog250")}
                  className="font-semibold text-primary underline underline-offset-2 hover:opacity-80"
                  title="Add more images per product"
                >
                  Enable feature for more images
                </Link>
              ) : (
                `Up to ${imageLimit} images per ${labels.item.toLowerCase()}`
              )}{" "}
              · JPG, PNG, WEBP · Max 5MB each
            </p>

            <div className="mt-2 space-y-2">
              {/* Upload area */}

              <label
                className={`flex min-h-12 items-center justify-center rounded-lg border border-dashed px-3 py-2 transition ${uploadingImage || totalImageCount >= imageLimit ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-neutral-50"}`}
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

                <div className="flex items-center gap-2">
                  <Upload className="h-4 w-4 shrink-0 text-neutral-500" />
                  <div className="text-sm font-medium">
                    {uploadingImage
                      ? "Uploading..."
                      : totalImageCount >= imageLimit
                        ? "Image limit reached"
                        : "Add images"}
                  </div>
                </div>
              </label>

              {/* EXISTING IMAGES */}

              {f.images && (
                <div>
                  <div className="mb-1 text-[11px] font-medium text-muted-foreground">
                    Uploaded images
                  </div>

                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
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
                  <div className="mb-1 text-[11px] font-medium text-muted-foreground">
                    Waiting for upload ({pendingImageFiles.length})
                  </div>

                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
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
                  deletion. They will be removed from Cloudinary after you save.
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
                OPTIONAL PRODUCT NOTE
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
                    {productMessage.label}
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
              <div className="flex items-center justify-between gap-2">
                <Label className="text-sm">
                  {combinationPricingSelected
                    ? "Variants"
                    : labels.variantTitle}
                </Label>
                {combinationPricingSelected && (
                  <span className="text-[11px] text-muted-foreground">
                    Category options
                  </span>
                )}
              </div>

              <div
                className={
                  combinationPricingSelected
                    ? "mt-2 flex flex-wrap gap-2"
                    : "mt-2 space-y-2"
                }
              >
                {(f.variants || []).map((v, vi) =>
                  combinationPricingSelected ? (
                    <div
                      key={v.id || vi}
                      className="rounded-md border bg-neutral-50 px-2 py-1.5"
                    >
                      <div className="mb-1 text-[11px] font-semibold">
                        {v.name}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(v.options || []).map((option, optionIndex) => (
                          <span
                            key={option.id || optionIndex}
                            className="rounded-full bg-white px-2 py-0.5 text-[11px] text-muted-foreground"
                          >
                            {option.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <Card key={v.id || vi} className="bg-neutral-50/50 p-3">
                      <div className="mb-2 text-sm font-medium">{v.name}</div>

                      <div className="space-y-1 border-l-2 border-neutral-200 pl-2">
                        {(v.options || []).map((o, oi) => (
                          <div
                            key={o.id || oi}
                            className="flex items-center gap-2"
                          >
                            <div className="flex-1 text-sm">{o.label}</div>

                            <>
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
                            </>
                          </div>
                        ))}
                      </div>
                    </Card>
                  ),
                )}
              </div>

              {(variantCombinationCount(f.variants) > 0 ||
                combinationPricingSelected) && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
                  <span className="text-sm font-medium">Variant pricing</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Per-option
                    </span>
                    <Switch
                      checked={combinationPricingSelected}
                      onCheckedChange={(enabled) =>
                        setF((current) => ({
                          ...current,
                          variantPricingMode: enabled
                            ? "combinations"
                            : "options",
                        }))
                      }
                      aria-label="Use combination pricing"
                    />
                    <span className="text-xs font-medium">Combinations</span>
                  </div>
                </div>
              )}

              <p className="mt-2 text-xs text-muted-foreground">
                {combinationPricingSelected
                  ? "Set price and availability per combination."
                  : labels.variantDescription}
              </p>

              {combinationPricingSelected &&
                variantCombinationCount(f.variants) > 0 && (
                  <div className="mt-3 border-t pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        {variantCombinationCount(f.variants).toLocaleString()}{" "}
                        combinations
                      </span>
                      <div className="flex items-center gap-1.5">
                        {matrixUndoSnapshot && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-xs"
                            onClick={undoGeneratePriceMatrix}
                            aria-label="Undo matrix regeneration"
                          >
                            Undo
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs"
                          onClick={generatePriceMatrix}
                          disabled={
                            variantCombinationCount(f.variants) >
                            MAX_VARIANT_COMBINATIONS
                          }
                        >
                          {(f.variantCombinations || []).length > 0
                            ? "Regenerate"
                            : "Generate matrix"}
                        </Button>
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Regenerate after option changes; existing prices stay.
                    </p>

                    {variantCombinationCount(f.variants) >
                      VARIANT_COMBINATION_WARNING_THRESHOLD && (
                      <p className="mt-2 text-xs text-amber-700">
                        This creates more than the{" "}
                        {VARIANT_COMBINATION_WARNING_THRESHOLD} combination
                        warning threshold. Review the total before generating.
                      </p>
                    )}

                    {variantCombinationCount(f.variants) >
                      MAX_VARIANT_COMBINATIONS && (
                      <p className="mt-2 text-xs text-danger">
                        Reduce the options to{" "}
                        {MAX_VARIANT_COMBINATIONS.toLocaleString()} or fewer
                        combinations to generate a matrix.
                      </p>
                    )}

                    {(f.variantCombinations || []).length > 0 && (
                      <div className="mt-2 max-h-72 space-y-1 overflow-auto rounded-lg border p-1.5">
                        {f.variantCombinations.map((combination) => (
                          <div
                            key={combination.key}
                            className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-center gap-2 rounded-md bg-neutral-50 px-2 py-1.5"
                          >
                            <span className="min-w-0 break-words text-[11px] font-medium leading-4">
                              {variantCombinationLabel(
                                f.variants,
                                combination.optionIds,
                              )}
                            </span>

                            <div className="relative">
                              <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs text-muted-foreground">
                                ₹
                              </span>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={combination.price ?? ""}
                                onChange={(event) =>
                                  updateVariantCombination(combination.key, {
                                    price:
                                      event.target.value === ""
                                        ? null
                                        : Number(event.target.value),
                                  })
                                }
                                className="h-8 w-full pl-6 text-xs"
                                aria-label={`Price for ${variantCombinationLabel(
                                  f.variants,
                                  combination.optionIds,
                                )}`}
                              />
                            </div>

                            <label className="flex shrink-0 items-center gap-1 text-[11px]">
                              <Switch
                                className="scale-90"
                                checked={combination.available !== false}
                                onCheckedChange={(available) =>
                                  updateVariantCombination(combination.key, {
                                    available,
                                  })
                                }
                                aria-label={`Availability for ${variantCombinationLabel(
                                  f.variants,
                                  combination.optionIds,
                                )}`}
                              />
                              {combination.available === false
                                ? "Unavailable"
                                : "Available"}
                            </label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              {combinationPricingSelected &&
                variantCombinationCount(f.variants) === 0 && (
                  <p className="mt-2 text-xs text-danger">
                    Combination pricing requires at least two variant groups.
                    Switch back to per-option pricing or choose a category with
                    more variant groups.
                  </p>
                )}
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
                DIET / GENDER / CUSTOM PRODUCT LABEL

                Shown for every business type - options, labels and
                visibility all come from Settings → Store.
            ================================================= */}

          {productLabel.enabled && (
            <div>
              <Label>{productLabel.title}</Label>

              <div className="mt-2 flex gap-2">
                {[
                  ...productLabel.options,
                  ...(productLabel.third ? [productLabel.third] : []),
                ].map((option) => {
                  const selected = f.diet === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        setF({
                          ...f,
                          diet: option.value,
                        })
                      }
                      className={`rounded-full px-4 py-2 text-sm font-medium transition ${selected ? "bg-primary text-primary-foreground" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"}`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              {productLabel.kind === "gender" && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Choose who this item is for, or keep it Unisex to show it to
                  everyone.
                </p>
              )}
            </div>
          )}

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
        </div>
      </Modal>
    </div>
  );
}

/* =========================================================
   PRODUCT / SERVICE ROW
========================================================= */

function ProductRow({
  p,
  onEdit,
  onCopy,
  onDelete,
  salonMode,
  hasProductBarcode = false,
  cats = [],
  stockMode,
  onAdjustStock,
  onPrint,
  adjusting = false,
}) {
  const sku = useMemo(() => skuFor(p, cats), [p, cats]);
  const isTracked =
    stockMode && p.stockQty !== null && p.stockQty !== undefined;
  const qty = isTracked ? Math.max(0, Number(p.stockQty) || 0) : 0;
  const outOfStock = isTracked && qty <= 0;
  const lowStock = isTracked && qty > 0 && qty <= 3;

  const copyToClipboard = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Failed to copy");
    }
  };

  const price = inr(p.discountPrice || p.price);
  const oldPrice = p.discountPrice ? inr(p.price) : null;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.985 }}
    >
      <Card
        className={`overflow-hidden border-neutral-200/80 px-2.5 py-2 shadow-none transition hover:bg-neutral-50/60 sm:px-3 ${
          outOfStock ? "bg-neutral-50/60" : "bg-white"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-neutral-100 ring-1 ring-black/5 sm:h-11 sm:w-11">
            {p.images?.[0] ? (
              <img
                src={p.images[0]}
                alt={p.name || (salonMode ? "Service" : "Product")}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className={`h-full w-full object-cover ${outOfStock ? "opacity-40 grayscale" : ""}`}
              />
            ) : (
              <div className="grid h-full w-full place-items-center text-neutral-300">
                <Package className="h-4 w-4" />
              </div>
            )}
            {outOfStock && (
              <span className="absolute inset-x-0 bottom-0 bg-black/60 py-px text-center text-[7px] font-bold uppercase leading-tight text-white">
                Out
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1">
                  {p.veg === true ? (
                    <span
                      className="mt-px grid h-3.5 w-3.5 shrink-0 place-items-center rounded-sm border border-emerald-600"
                      title="Vegetarian"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                    </span>
                  ) : p.veg === false ? (
                    <span
                      className="mt-px grid h-3.5 w-3.5 shrink-0 place-items-center rounded-sm border border-rose-600"
                      title="Non-Vegetarian"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
                    </span>
                  ) : null}
                  <p
                    className="truncate text-[13px] font-semibold leading-5 text-neutral-900"
                    title={p.name}
                  >
                    {p.name}
                  </p>
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4 text-muted-foreground">
                  <span className="font-mono text-[10px] text-neutral-500">
                    {sku}
                  </span>
                  {isTracked && (
                    <span
                      className={
                        outOfStock
                          ? "font-medium text-rose-600"
                          : lowStock
                            ? "font-medium text-amber-600"
                            : "text-neutral-500"
                      }
                    >
                      • {outOfStock ? "Out of stock" : `${qty} in stock`}
                    </span>
                  )}
                  {p.available === false && (
                    <span className="font-medium text-rose-600">
                      • Unavailable
                    </span>
                  )}
                  {p.variants?.length > 0 && (
                    <span className="text-neutral-500">
                      • {p.variants.length} var
                    </span>
                  )}
                  {p.addons?.length > 0 && (
                    <span className="text-neutral-500">
                      • {p.addons.length} add-on
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 self-start">
                <div className="shrink-0 text-right">
                  <div className="text-[13px] font-semibold leading-5 text-neutral-900">
                    {price}
                  </div>
                  {oldPrice && (
                    <div className="text-[10px] leading-4 text-neutral-400 line-through">
                      {oldPrice}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-0.5">
                  {!salonMode && hasProductBarcode && (
                    <button
                      type="button"
                      onClick={() => onPrint?.(p)}
                      className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                      aria-label={`Print label for ${p.name}`}
                      title="Print label"
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCopy?.(p)}
                    className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                    aria-label={`Copy ${p.name}`}
                    title="Copy"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(p)}
                    className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                    aria-label={`Edit ${p.name}`}
                    title="Edit"
                  >
                    <Edit className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(p)}
                    className="grid h-8 w-8 place-items-center rounded-md text-neutral-400 transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Delete ${p.name}`}
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {(isTracked || !salonMode) && (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {hasProductBarcode && p.barcode ? (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(p.barcode)}
                      className="inline-flex max-w-full items-center gap-1 text-[10px] font-mono text-neutral-400 hover:text-neutral-700"
                      title="Copy barcode"
                    >
                      <Barcode className="h-3 w-3 shrink-0" />
                      <span className="truncate max-w-[140px] sm:max-w-[220px]">
                        {p.barcode}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}
                </div>

                {isTracked && (
                  <div className="flex shrink-0 items-center rounded-md border border-neutral-200 bg-white">
                    <button
                      type="button"
                      disabled={adjusting}
                      onClick={() => onAdjustStock?.(p, Math.max(0, qty - 1))}
                      className="grid h-7 w-7 place-items-center text-neutral-500 transition hover:bg-neutral-50 disabled:opacity-40"
                      aria-label={`Decrease stock for ${p.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`min-w-[1.5rem] px-0.5 text-center text-xs font-semibold ${
                        outOfStock
                          ? "text-rose-600"
                          : lowStock
                            ? "text-amber-600"
                            : "text-neutral-900"
                      }`}
                    >
                      {qty}
                    </span>
                    <button
                      type="button"
                      disabled={adjusting}
                      onClick={() => onAdjustStock?.(p, qty + 1)}
                      className="grid h-7 w-7 place-items-center text-neutral-500 transition hover:bg-neutral-50 disabled:opacity-40"
                      aria-label={`Increase stock for ${p.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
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
