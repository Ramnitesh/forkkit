import { normalizeBadges } from "@/lib/business/badges";
import { normalizeProductValue } from "@/lib/catalog/product-types";
import { resolveVariantPricingMode } from "@/lib/catalog/variant-combinations";
import { BLANK } from "./blank-product";

/* The GST fields of the product form: rate, HSN/SAC and the inclusive choice. */
function gstFormFields(p) {
  return {
    gstRate: p.gstRate === null || p.gstRate === undefined ? "" : String(p.gstRate),
    hsnSac: p.hsnSac || "",
    taxInclusive: p.taxInclusive === true ? "yes" : p.taxInclusive === false ? "no" : "",
  };
}

/* Editing or copying an item, and changing its category. */
export function createEditProductActions({
  setMatrixUndoSnapshot,
  setEditing,
  setPendingDeletedImages,
  setPendingImageFiles,
  setPendingImagePreviews,
  setF,
  productLabel,
  applyCategoryTemplate,
  cats,
  setOpen,
  canAddNewProduct,
  f,
}) {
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
      sku: p.sku || "",
      ...gstFormFields(p),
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
      sku: "",
      /* Tax follows the product, not the physical item: a copy keeps it. */
      ...gstFormFields(p),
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

  return { openEdit, openCopy, onCategoryChange };
}
