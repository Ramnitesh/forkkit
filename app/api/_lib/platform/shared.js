/* Response and input helpers for the platform admin actions. */
import { NextResponse } from "next/server";

/* =========================================================
   HELPERS
========================================================= */

export function json(data, status = 200) {
  return NextResponse.json(data, { status });
}

/* =========================================================
   UUID VALIDATION
========================================================= */

export function isValidUUID(value) {
  if (!value) return false;

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value),
  );
}

export function normalizeText(value) {
  return String(value ?? "").trim();
}

export function normalizeName(value) {
  return normalizeText(value).toLowerCase();
}

export function parseOptionalNumber(value) {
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

  const parsed = Number(cleaned);

  return Number.isFinite(parsed) ? parsed : null;
}

export function parseBooleanField(value) {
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

/*
 * Validate a product type cell against the store's resolved label kind:
 * gender stores accept men/women/unisex, diet stores veg/nonveg (the
 * "non-veg" spelling from exports is folded in).
 */
export function parseDiet(value, kind) {
  const normalized = normalizeText(value).toLowerCase();

  if (!normalized) {
    return null;
  }

  if (kind === "gender") {
    return ["men", "women", "unisex"].includes(normalized) ? normalized : null;
  }

  if (normalized === "non-veg") return "nonveg";

  return ["veg", "nonveg"].includes(normalized) ? normalized : null;
}

export function parseBadges(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeText(entry)).filter(Boolean);
  }

  if (!value && value !== 0) {
    return [];
  }

  return String(value)
    .split(/[|,;\n]/)
    .map((entry) => normalizeText(entry))
    .filter(Boolean);
}
