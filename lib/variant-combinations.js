export const MAX_VARIANT_GROUPS = 6;
export const MAX_VARIANT_COMBINATIONS = 5000;
export const VARIANT_PRICING_MODES = ["options", "combinations"];

const configuredWarningThreshold = Number(
  process.env.NEXT_PUBLIC_VARIANT_COMBINATION_WARNING_THRESHOLD,
);

export const VARIANT_COMBINATION_WARNING_THRESHOLD =
  Number.isInteger(configuredWarningThreshold) && configuredWarningThreshold > 0
    ? configuredWarningThreshold
    : 100;

export function resolveVariantPricingMode(product) {
  const requested = String(product?.variantPricingMode || "")
    .trim()
    .toLowerCase();

  if (VARIANT_PRICING_MODES.includes(requested)) return requested;

  return Array.isArray(product?.variantCombinations) &&
    product.variantCombinations.length > 0
    ? "combinations"
    : "options";
}

export function usesVariantCombinations(product) {
  return (
    resolveVariantPricingMode(product) === "combinations" &&
    Array.isArray(product?.variantCombinations) &&
    product.variantCombinations.length > 0
  );
}

function idPart(value) {
  return (
    String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "option"
  );
}

function optionLabel(option) {
  return String(
    option && typeof option === "object" ? option.label : option || "",
  ).trim();
}

export function ensureVariantIds(variants) {
  return (Array.isArray(variants) ? variants : []).map((variant, variantIndex) => {
    const name = String(variant?.name || "").trim();
    const id =
      String(variant?.id || "").trim() ||
      `variant-${variantIndex + 1}-${idPart(name)}`;

    return {
      ...variant,
      id,
      name,
      options: (Array.isArray(variant?.options) ? variant.options : []).map(
        (option, optionIndex) => {
          const label = optionLabel(option);

          return {
            ...(option && typeof option === "object" ? option : {}),
            id:
              String(option?.id || "").trim() ||
              `${id}-option-${optionIndex + 1}-${idPart(label)}`,
            label,
          };
        },
      ),
    };
  });
}

export function sanitizeVariantDefinitions(variants) {
  const seenGroups = new Set();

  return ensureVariantIds(variants)
    .map((variant, variantIndex) => {
      let id = variant.id;
      let suffix = 1;

      while (seenGroups.has(id)) {
        suffix += 1;
        id = `${variant.id}-${suffix}`;
      }

      seenGroups.add(id);

      const seenOptions = new Set();
      const options = variant.options
        .filter((option) => option.label)
        .filter((option) => {
          const key = option.label.toLowerCase();

          if (seenOptions.has(key)) return false;
          seenOptions.add(key);
          return true;
        })
        .map((option) => ({
          id: option.id,
          label: option.label,
        }));

      return {
        id,
        name: variant.name,
        options,
        _index: variantIndex,
      };
    })
    .filter((variant) => variant.name && variant.options.length)
    .map(({ _index, ...variant }) => variant);
}

export function variantCombinationKey(optionIds) {
  if (!optionIds || typeof optionIds !== "object" || Array.isArray(optionIds)) {
    return "";
  }

  return JSON.stringify(
    Object.entries(optionIds)
      .filter(([variantId, optionId]) => variantId && optionId)
      .sort(([left], [right]) => left.localeCompare(right)),
  );
}

export function variantCombinationCount(variants) {
  const groups = sanitizeVariantDefinitions(variants);

  if (groups.length < 2 || groups.length > MAX_VARIANT_GROUPS) return 0;

  let count = 1;

  for (const group of groups) {
    count *= group.options.length;
    if (!Number.isSafeInteger(count)) return Number.MAX_SAFE_INTEGER;
  }

  return count;
}

export function variantCombinationLabel(variants, optionIds) {
  const selected = optionIds || {};

  return ensureVariantIds(variants)
    .map((variant) => {
      const option = variant.options.find(
        (item) => item.id === selected[variant.id],
      );

      return option ? `${variant.name}: ${option.label}` : null;
    })
    .filter(Boolean)
    .join(" | ");
}

export function generateVariantCombinations(
  variants,
  previous = [],
  basePrice = 0,
) {
  const groups = sanitizeVariantDefinitions(variants);
  const count = variantCombinationCount(groups);

  if (
    groups.length < 2 ||
    groups.length > MAX_VARIANT_GROUPS ||
    count === 0 ||
    count > MAX_VARIANT_COMBINATIONS
  ) {
    return { count, combinations: null };
  }

  const previousCombinations = Array.isArray(previous) ? previous : [];
  const previousByKey = new Map(
    previousCombinations.map((combination) => {
      const optionIds = combination?.optionIds || {};

      return [
        variantCombinationKey(optionIds),
        combination,
      ];
    }),
  );
  const findPreviousCombination = (optionIds) => {
    const exact = previousByKey.get(variantCombinationKey(optionIds));

    if (exact) return exact;

    const currentGroupCount = Object.keys(optionIds).length;

    return previousCombinations.find((combination) => {
      const previousOptionIds = combination?.optionIds;

      if (
        !previousOptionIds ||
        Object.keys(previousOptionIds).length >= currentGroupCount
      ) {
        return false;
      }

      return Object.entries(previousOptionIds).every(
        ([groupId, optionId]) => optionIds[groupId] === optionId,
      );
    });
  };
  const combinations = [];
  const selected = {};

  const append = (groupIndex, delta) => {
    if (groupIndex === groups.length) {
      const optionIds = { ...selected };
      const key = variantCombinationKey(optionIds);
      const existing = findPreviousCombination(optionIds);
      const existingPrice = Number(existing?.price);

      combinations.push({
        key,
        optionIds,
        price:
          existing?.price !== null &&
          existing?.price !== undefined &&
          existing?.price !== "" &&
          Number.isFinite(existingPrice) &&
          existingPrice >= 0
            ? existingPrice
            : Math.round((Number(basePrice || 0) + delta) * 100) / 100,
        available: existing?.available !== false,
      });

      return;
    }

    const group = groups[groupIndex];

    for (const option of group.options) {
      selected[group.id] = option.id;
      append(groupIndex + 1, delta + Number(option.priceDelta || 0));
    }

    delete selected[group.id];
  };

  append(0, 0);

  return { count, combinations };
}

export function sanitizeVariantCombinations(combinations, variants) {
  const groups = sanitizeVariantDefinitions(variants);
  const validOptions = new Map(
    groups.map((group) => [
      group.id,
      new Set(group.options.map((option) => option.id)),
    ]),
  );
  const seen = new Set();

  return (Array.isArray(combinations) ? combinations : [])
    .map((combination) => {
      const optionIds = combination?.optionIds;

      if (
        !optionIds ||
        typeof optionIds !== "object" ||
        Array.isArray(optionIds) ||
        Object.keys(optionIds).length !== groups.length ||
        groups.some(
          (group) => !validOptions.get(group.id)?.has(optionIds[group.id]),
        )
      ) {
        return null;
      }

      const key = variantCombinationKey(optionIds);

      if (!key || seen.has(key)) return null;
      seen.add(key);

      const rawPrice = combination.price;
      const price =
        rawPrice === "" || rawPrice === null || rawPrice === undefined
          ? null
          : Number(rawPrice);

      return {
        key,
        optionIds: Object.fromEntries(
          groups.map((group) => [group.id, optionIds[group.id]]),
        ),
        price:
          Number.isFinite(price) && price >= 0
            ? Math.round(price * 100) / 100
            : null,
        available: combination.available !== false,
      };
    })
    .filter(Boolean);
}

export function validateVariantCombinations(combinations, variants) {
  if (!Array.isArray(combinations) || combinations.length === 0) {
    return { valid: true };
  }

  const expectedCount = variantCombinationCount(variants);

  if (expectedCount === 0) {
    return {
      valid: false,
      error: "Combination pricing requires 2 to 6 variant groups.",
    };
  }

  if (expectedCount > MAX_VARIANT_COMBINATIONS) {
    return {
      valid: false,
      error: `This selection creates ${expectedCount.toLocaleString()} combinations. Reduce the options to  ${MAX_VARIANT_COMBINATIONS.toLocaleString()} or fewer.`,
    };
  }

  const normalized = sanitizeVariantCombinations(combinations, variants);

  if (normalized.length !== expectedCount) {
    return {
      valid: false,
      error: "Generate a price and availability record for every combination.",
    };
  }

  if (
    normalized.some(
      (combination) =>
        combination.available &&
        (combination.price === null || !Number.isFinite(combination.price)),
    )
  ) {
    return {
      valid: false,
      error: "Set a price or mark each unpriced combination unavailable.",
    };
  }

  return { valid: true };
}

export function syncVariantCombinations(previous, variants, basePrice = 0) {
  if (!Array.isArray(previous) || previous.length === 0) return [];

  const generated = generateVariantCombinations(
    variants,
    previous,
    basePrice,
  );

  if (generated.count === 0) return [];

  return generated.combinations || previous;
}
