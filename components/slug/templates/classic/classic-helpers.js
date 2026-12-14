/* Price and service-type helpers for the classic store template. */

export const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

export const detectServiceType = (product) => {
  if (["men", "women", "unisex"].includes(product?.diet?.toLowerCase())) {
    return product.diet.toLowerCase();
  }

  if (product.serviceType) {
    return product.serviceType.toLowerCase();
  }

  const text =
    `${product.name || ""} ${product.description || ""}`.toLowerCase();

  if (/\bmen\b|\bmen's\b|\bmens\b|\bgents\b|\bmale\b/.test(text)) {
    return "men";
  }

  if (/\bwomen\b|\bwomen's\b|\bwomens\b|\bladies\b|\bfemale\b/.test(text)) {
    return "women";
  }

  return "unisex";
};

export const getDiscountPercent = (product) => {
  if (!product.discountPrice || !product.price) return null;

  return Math.round(100 - (product.discountPrice / product.price) * 100);
};
