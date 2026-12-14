const BROKEN_BAKERY_IMAGE_ID = "photo-1587244141541-6b3e5b8b0ba1";
const FALLBACK_BAKERY_IMAGE =
  "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=512&q=80&fm=jpg";

export function getTenantIconImageUrl(logo, size) {
  if (!logo) return "";

  try {
    const url = new URL(logo);

    if (
      url.hostname === "images.unsplash.com" &&
      url.pathname.endsWith(`/${BROKEN_BAKERY_IMAGE_ID}`)
    ) {
      return FALLBACK_BAKERY_IMAGE;
    }

    if (!url.hostname.endsWith("cloudinary.com")) {
      return logo;
    }

    const uploadMarker = "/upload/";
    const uploadIndex = url.pathname.indexOf(uploadMarker);

    if (uploadIndex === -1) {
      return logo;
    }

    url.pathname = `${url.pathname.slice(
      0,
      uploadIndex + uploadMarker.length,
    )}f_png,w_${size},h_${size},c_fill/${url.pathname.slice(
      uploadIndex + uploadMarker.length,
    )}`;

    return url.toString();
  } catch {
    return logo;
  }
}
