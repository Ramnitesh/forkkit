/* Reads the rows of a bulk upload and says which of them can be imported. */

export function normalizeText(value) {
  return String(value ?? "").trim();
}

function normalizeName(value) {
  return normalizeText(value).toLowerCase();
}

function parseNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const cleaned = String(value).replace(/[^0-9.+\-]/g, "");

  if (!cleaned || cleaned === "." || cleaned === "-") {
    return null;
  }

  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseBooleanField(value) {
  if (typeof value === "boolean") {
    return value;
  }

  if (value === null || value === undefined || value === "") {
    return null;
  }

  const text = String(value).trim().toLowerCase();

  if (["true", "1", "yes", "y"].includes(text)) {
    return true;
  }

  if (["false", "0", "no", "n"].includes(text)) {
    return false;
  }

  return null;
}

function parseDiet(value) {
  const normalized = normalizeText(value).toLowerCase();

  if (!normalized) {
    return null;
  }

  if (normalized === "non-veg") return "nonveg";

  /*
   * The column carries either the diet set or the gender set depending
   * on the store's product label; the server re-validates against the
   * store's kind on import.
   */
  return ["veg", "nonveg", "men", "women", "unisex"].includes(normalized)
    ? normalized
    : null;
}

function parseBadges(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeText(entry)).filter(Boolean);
  }

  if (value === null || value === undefined || value === "") {
    return [];
  }

  return String(value)
    .split(/[|,;\n]/)
    .map((entry) => normalizeText(entry))
    .filter(Boolean);
}

function getCellValue(row, keys) {
  if (!row || typeof row !== "object") {
    return "";
  }

  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) {
      return row[key];
    }

    const matchCandidate = Object.keys(row).find(
      (entry) => normalizeName(entry) === normalizeName(key),
    );

    if (matchCandidate && row[matchCandidate] !== undefined) {
      return row[matchCandidate];
    }
  }

  return "";
}

export function buildPreviewData({
  uploadedCategories,
  uploadedProducts,
  existingCategories,
  existingProducts,
}) {
  const existingCategoryMap = new Map(
    existingCategories.map((category) => [
      normalizeName(category.name),
      category,
    ]),
  );

  const existingProductMap = new Map(
    existingProducts.map((product) => [
      `${normalizeName(product.categoryName || "")}::${normalizeName(product.name)}`,
      product,
    ]),
  );

  const seenCategoryNames = new Set();
  const categoryPreview = uploadedCategories.map((entry, index) => {
    const rawName = normalizeText(getCellValue(entry, ["name", "category"]));
    const rawIcon = normalizeText(getCellValue(entry, ["icon"]));
    const rawOrder = getCellValue(entry, ["order", "order_index", "sortOrder"]);
    const numericOrder = parseNumber(rawOrder);

    const nameKey = normalizeName(rawName);
    const errors = [];

    if (!rawName) {
      errors.push("Name is required");
    }

    if (
      rawOrder !== "" &&
      rawOrder !== null &&
      rawOrder !== undefined &&
      numericOrder === null
    ) {
      errors.push("Order must be numeric");
    }

    if (nameKey && seenCategoryNames.has(nameKey)) {
      errors.push("Duplicate category name");
    }

    if (nameKey) {
      seenCategoryNames.add(nameKey);
    }

    let status = "Ready";

    if (errors.length) {
      status = "Error";
    } else if (existingCategoryMap.has(nameKey)) {
      status = "Existing";
    }

    return {
      row: index + 2,
      name: rawName,
      icon: rawIcon,
      order: rawOrder,
      orderNumber: numericOrder,
      status,
      errors,
      key: nameKey,
    };
  });

  const productSeen = new Set();
  const categoryNameMap = new Map([
    ...existingCategoryMap.entries(),
    ...uploadedCategories
      .map((entry) => normalizeText(getCellValue(entry, ["name", "category"])))
      .filter(Boolean)
      .map((name) => [normalizeName(name), { name }]),
  ]);

  const productPreview = uploadedProducts.map((entry, index) => {
    const categoryName = normalizeText(
      getCellValue(entry, ["category", "categoryName", "category_name"]),
    );
    const name = normalizeText(
      getCellValue(entry, ["name", "product", "productName"]),
    );
    const description = normalizeText(
      getCellValue(entry, ["description", "desc"]),
    );
    const priceValue = parseNumber(getCellValue(entry, ["price"]));
    const discountValue = parseNumber(
      getCellValue(entry, ["discountPrice", "discount_price"]),
    );
    const dietValue = parseDiet(getCellValue(entry, ["diet"]));
    const availableValue = parseBooleanField(
      getCellValue(entry, ["available"]),
    );
    const badgesValue = parseBadges(getCellValue(entry, ["badges"]));

    const errors = [];

    if (!categoryName) {
      errors.push("Category is required");
    } else if (!categoryNameMap.has(normalizeName(categoryName))) {
      errors.push("Category not found");
    }

    if (!name) {
      errors.push("Name is required");
    }

    if (priceValue === null) {
      errors.push("Price must be numeric");
    } else if (priceValue < 0) {
      errors.push("Price cannot be negative");
    }

    if (discountValue !== null && discountValue < 0) {
      errors.push("Discount price cannot be negative");
    } else if (
      discountValue !== null &&
      (priceValue === null || discountValue > priceValue)
    ) {
      errors.push("Discount price cannot be greater than price");
    }

    if (
      getCellValue(entry, ["diet"]) !== "" &&
      getCellValue(entry, ["diet"]) !== null &&
      getCellValue(entry, ["diet"]) !== undefined &&
      !dietValue
    ) {
      errors.push("Diet must be veg or nonveg (men, women or unisex)");
    }

    if (
      getCellValue(entry, ["available"]) !== "" &&
      getCellValue(entry, ["available"]) !== null &&
      getCellValue(entry, ["available"]) !== undefined &&
      availableValue === null
    ) {
      errors.push("Available must be true or false");
    }

    const productKey = `${normalizeName(categoryName)}::${normalizeName(name)}`;

    if (productSeen.has(productKey)) {
      errors.push("Duplicate product in uploaded file");
    }

    const keyForExisting = existingProductMap.get(productKey);
    let status = "Ready";

    if (errors.length) {
      status = "Error";
    } else if (keyForExisting) {
      status = "Existing";
    } else if (productSeen.has(productKey)) {
      status = "Duplicate";
    }

    if (name && categoryName) {
      productSeen.add(productKey);
    }

    return {
      row: index + 2,
      category: categoryName,
      name,
      description,
      price: priceValue,
      discountPrice: discountValue,
      diet: dietValue || normalizeText(getCellValue(entry, ["diet"])),
      available:
        availableValue ?? parseBooleanField(getCellValue(entry, ["available"])),
      badges: badgesValue,
      status,
      errors,
      key: productKey,
    };
  });

  return {
    categories: categoryPreview,
    products: productPreview,
  };
}
