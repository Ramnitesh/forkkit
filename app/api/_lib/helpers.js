import { NextResponse } from "next/server";

/**
 * Centralized response + serialization helpers shared by all API routes.
 * (Previously duplicated across app/api/[[...path]]/route.js and every
 * route-specific file.)
 */

export const json = (data, status = 200) => NextResponse.json(data, { status });

export const publicJson = (data, maxAge = 60) =>
  NextResponse.json(data, {
    status: 200,
    headers: {
      "Cache-Control": `public, max-age=${maxAge}, stale-while-revalidate=300`,
    },
  });

export const err = (msg, status = 400) =>
  NextResponse.json({ error: msg }, { status });

export function jsonValue(value) {
  if (value === undefined || value === null) return null;

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return value;
}

export function buildUpdate(body, allowedFields) {
  const set = [];
  const values = [];

  for (const key of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      set.push(`"${key}"=$${values.length + 1}`);
      values.push(jsonValue(body[key]));
    }
  }

  return {
    set,
    values,
  };
}

export function normalizeCategoryTemplate(body) {
  const customVariants = (body.customVariants || [])
    .map((variant) => ({
      name: String(variant.name || "").trim(),
      options: (variant.options || [])
        .map((option) => ({
          label: String(option.label || "").trim(),
        }))
        .filter((option) => option.label),
    }))
    .filter((variant) => variant.name && variant.options.length);

  const customAddons = (body.customAddons || [])
    .map((addon) => ({
      name: String(addon.name || "").trim(),
    }))
    .filter((addon) => addon.name);

  const customFlags = body.customFlags || {};

  return {
    customVariants,
    customAddons,
    customFlags,
  };
}