import { isStoreImage } from "@/lib/core/media-paths.mjs";

const MAX_BYTES = 1024 * 1024;
const FETCH_TIMEOUT_MS = 4000;

/** Size and colour components of a JPEG, or null when the bytes are not a usable JPEG. */
export function jpegInfo(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

  let at = 2;

  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at += 1;
      continue;
    }

    const marker = bytes[at + 1];

    if (marker === 0xff) {
      at += 1;
      continue;
    }

    /* Start of frame: baseline, extended or progressive. */
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const components = bytes[at + 9];
      const height = (bytes[at + 5] << 8) | bytes[at + 6];
      const width = (bytes[at + 7] << 8) | bytes[at + 8];

      if (!width || !height || ![1, 3].includes(components)) return null;

      return { width, height, components };
    }

    at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
  }

  return null;
}

/** The delivery URL asking Cloudinary for a small JPEG on white (PDF viewers draw JPEG natively). */
export function pdfImageUrl(imageUrl) {
  try {
    const url = new URL(imageUrl);

    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") return null;
    if (!url.pathname.includes("/upload/")) return null;

    url.pathname = url.pathname.replace("/upload/", "/upload/f_jpg,b_white,w_500,q_85/");

    return url.href;
  } catch {
    return null;
  }
}

/**
 * Download one of a store's own images for the PDF. Returns
 * { jpeg, width, height, components } or null (the PDF is then made without it).
 */
export async function loadPdfImage(imageUrl, tenantId) {
  if (!imageUrl || !isStoreImage(imageUrl, tenantId)) return null;

  const url = pdfImageUrl(imageUrl);

  if (!url) return null;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: "error" });

    if (!res.ok) return null;

    const bytes = new Uint8Array(await res.arrayBuffer());

    if (bytes.length > MAX_BYTES) return null;

    const info = jpegInfo(bytes);

    return info ? { jpeg: bytes, ...info } : null;
  } catch {
    return null;
  }
}
