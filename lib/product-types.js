export const SERVICE_TEMPLATES = [
  "salon",
  "spa",
  "gym",
  "pet_grooming",
  "pet-grooming",
  "local_services",
  "laundry",
  "coworking",
  "hotel",
  "guest_house",
];

export function isServiceTemplate(template) {
  return SERVICE_TEMPLATES.includes(String(template || "").toLowerCase());
}

export function normalizeProductType(value, template) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  if (isServiceTemplate(template)) {
    return ["men", "women", "unisex"].includes(normalized)
      ? normalized
      : "unisex";
  }

  return ["veg", "nonveg"].includes(normalized) ? normalized : "veg";
}
