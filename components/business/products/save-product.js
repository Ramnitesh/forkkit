import { toast } from "sonner";
import {
  MAX_VARIANT_GROUPS,
  sanitizeVariantCombinations,
  resolveVariantPricingMode,
  validateVariantCombinations,
} from "@/lib/catalog/variant-combinations";
import { schemaFor } from "./product-codes";
import { createBarcode } from "./barcode";

/* Saving an item. */
export function createProductSave({
  f,
  labels,
  editing,
  canAddNewProduct,
  cats,
  pendingImageFiles,
  imageLimit,
  productLabel,
  salonMode,
  stockMode,
  hasProductBarcode,
  setSaving,
  setUploadingImage,
  router,
  catalogUpgradeHref,
  uploadPendingProductImages,
  pendingDeletedImages,
  deleteImagesFromCloudinary,
  setPendingDeletedImages,
  setPendingImageFiles,
  setPendingImagePreviews,
  setMatrixUndoSnapshot,
  setOpen,
  load,
}) {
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

      sku: (f.sku || "").trim(),

      gstRate: f.gstRate === "" || f.gstRate === undefined ? null : Number(f.gstRate),
      hsnSac: (f.hsnSac || "").trim() || null,
      taxInclusive: f.taxInclusive === "yes" ? true : f.taxInclusive === "no" ? false : null,

      /* Every new product receives a real, unique EAN if staff leave the
         field blank; this prevents labels from sharing a placeholder code. */
      ...(hasProductBarcode && !salonMode
        ? { barcode: f.barcode.trim() || createBarcode() }
        : {}),
      manufacturingDate: s.showExpiryDates ? f.manufacturingDate || null : null,
      expiryDate: s.showExpiryDates ? f.expiryDate || null : null,
      ...(hasProductBarcode && !salonMode ? { labelConfig: f.labelConfig } : {}),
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

  return { save };
}
