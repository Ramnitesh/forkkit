import { toast } from "sonner";
import { generateVariantCombinations, MAX_VARIANT_COMBINATIONS } from "@/lib/catalog/variant-combinations";
import { schemaFor } from "./product-codes";

/* Editing variants and add-ons, and what the category offers. */
export function getVariantEditing({
  setMatrixUndoSnapshot,
  f,
  setF,
  matrixUndoSnapshot,
  cats,
  salonMode,
  getExistingImageCount,
  pendingImageFiles,
}) {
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

  return {
    updateVariantOption,
    generatePriceMatrix,
    undoGeneratePriceMatrix,
    updateVariantCombination,
    updateAddon,
    currentCat,
    schema,
    anyExtra,
    existingImageCount,
    totalImageCount,
  };
}
