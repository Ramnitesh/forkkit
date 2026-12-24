/* =========================================================
   BLANK PRODUCT
========================================================= */
export const BLANK = {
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
  sku: "",
  /* GST: "" = business default. taxInclusive: "" | "yes" | "no". */
  gstRate: "",
  hsnSac: "",
  taxInclusive: "",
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
