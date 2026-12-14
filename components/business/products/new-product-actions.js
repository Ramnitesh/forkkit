import { toast } from "sonner";
import { syncVariantsFromCategory, syncAddonsFromCategory } from "@/lib/catalog/product-sync";
import { syncVariantCombinations } from "@/lib/catalog/variant-combinations";
import { createId } from "@/lib/core/id";
import { BLANK } from "./blank-product";

/* Starting a new item from its category's template. */
export function createNewProductActions({
  cats,
  productLimit,
  items,
  labels,
  freePlan,
  router,
  catalogUpgradeHref,
  setMatrixUndoSnapshot,
  selectedCategories,
  setEditing,
  setPendingDeletedImages,
  setPendingImageFiles,
  setPendingImagePreviews,
  setF,
  productLabel,
  setOpen,
}) {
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

  return { applyCategoryTemplate, canAddNewProduct, openNewInCat };
}
