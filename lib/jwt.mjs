import crypto from "crypto";

import { getJwtSecret } from "./jwt-secret.mjs";

const DEFAULT_EXPIRY_SECONDS = 60 * 60 * 24 * 7;
const JWT_HEADER = { alg: "HS256", typ: "JWT" };

function encodeBase64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function decodeBase64Url(input) {
  if (
    typeof input !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(input) ||
    input.length % 4 === 1
  ) {
    return null;
  }

  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const decoded = Buffer.from(`${base64}${padding}`, "base64");

  return encodeBase64Url(decoded) === input ? decoded : null;
}

export function signToken(payload, expSeconds = DEFAULT_EXPIRY_SECONDS) {
  const secret = getJwtSecret();

  if (!Number.isFinite(expSeconds) || expSeconds <= 0) {
    throw new RangeError("Token expiry must be a positive finite number");
  }

  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + expSeconds };
  const headerPart = encodeBase64Url(JSON.stringify(JWT_HEADER));
  const payloadPart = encodeBase64Url(JSON.stringify(body));
  const data = `${headerPart}.${payloadPart}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest();

  return `${data}.${encodeBase64Url(signature)}`;
}

export function verifyToken(token) {
  const secret = getJwtSecret();

  if (typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) return null;

  const [headerPart, payloadPart, signaturePart] = parts;

  try {
    const headerBytes = decodeBase64Url(headerPart);
    const payloadBytes = decodeBase64Url(payloadPart);
    const suppliedSignature = decodeBase64Url(signaturePart);

    if (!headerBytes || !payloadBytes || !suppliedSignature) return null;

    const header = JSON.parse(headerBytes.toString("utf8"));
    if (header?.alg !== "HS256" || header?.typ !== "JWT") return null;

    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(`${headerPart}.${payloadPart}`)
      .digest();

    if (
      suppliedSignature.length !== expectedSignature.length ||
      !crypto.timingSafeEqual(suppliedSignature, expectedSignature)
    ) {
      return null;
    }

    const payload = JSON.parse(payloadBytes.toString("utf8"));

    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload) ||
      !Number.isFinite(payload.iat) ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= payload.iat ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function extractToken(request) {
  const auth = request.headers.get("authorization") || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7);
  return null;
}
