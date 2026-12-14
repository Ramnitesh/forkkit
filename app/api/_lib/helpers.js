import { NextResponse } from "next/server";
import {
  parseJsonRequestData,
  phoneRequestSchema,
} from "../../../lib/core/api-validation.mjs";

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

/**
 * `code` is an optional machine-readable discriminator alongside the
 * human-readable `error`. Clients switch on it to decide what to do next
 * (e.g. POST /api/checkout answers 409 `otp_required` and the storefront
 * opens an OTP step). Omit it for ordinary validation failures - the
 * message is all those callers have ever looked at.
 */
export const err = (msg, status = 400, code = null) =>
  NextResponse.json(code ? { error: msg, code } : { error: msg }, { status });

export async function parseJsonRequest(request, schema) {
  const result = await parseJsonRequestData(request, schema);
  if (!result.ok) {
    return {
      error: err("Invalid request body", 400),
    };
  }
  return { data: result.data };
}

export { phoneRequestSchema };

/** The response to send when a body has the wrong shape, else null. */
export const refuseBody = (schema, body) =>
  schema.safeParse(body).success ? null : err("Invalid request body", 400);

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
      id: String(variant.id || "").trim() || undefined,
      name: String(variant.name || "").trim(),
      options: (variant.options || [])
        .map((option) => ({
          id: String(option.id || "").trim() || undefined,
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