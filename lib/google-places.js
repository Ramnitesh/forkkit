/**
 * Server-side Google Places helper.
 *
 * Fetches the public Google rating for a tenant's storefront location so the
 * website footer can show real stars instead of a static "rate us" link.
 *
 * Auth / cost
 * -----------
 * Uses the Places API (New) `places:searchText` endpoint. A standard API key
 * requires a billing account, but Google also offers a FREE "Maps Demo Key"
 * that needs no credit card and covers Places API (New):
 *
 *   https://mapsplatform.google.com/maps-demo-key
 *
 * The same env var (`GOOGLE_PLACES_API_KEY`) works for either key. Demo keys
 * have a per-API daily quota, so results are cached in-process for 24h and the
 * request is time-boxed so a slow Google call can never block a page render.
 *
 * Only server code may import this module - the key must never be exposed as
 * `NEXT_PUBLIC_`.
 */

const GOOGLE_PLACES_API_KEY =
  process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const REQUEST_TIMEOUT_MS = 4000;
const FIELD_MASK =
  "places.id,places.displayName,places.rating,places.userRatingCount,places.googleMapsUri";

/** @type {Map<string, { expires: number, value: object | null }>} */
const cache = new Map();

function cacheKey({ latitude, longitude, name, address }) {
  return `${latitude},${longitude},${name || ""},${address || ""}`.toLowerCase();
}

/**
 * Fetch the Google rating for a store.
 *
 * @param {object} [options]
 * @param {number} [options.latitude]  - decimal degrees, -90..+90
 * @param {number} [options.longitude] - decimal degrees, -180..+180
 * @param {string} [options.name]      - store name, used to disambiguate the search
 * @param {string} [options.address]   - human-readable address, used in the query
 * @returns {Promise<null | {rating: number, userRatingCount: number,
 *   googleMapsUri?: string}>}  `null` when the key is missing or the lookup fails.
 */
export async function getStoreGoogleRatingSafe({
  latitude,
  longitude,
  name,
  address,
} = {}) {
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  // No key configured: let the UI fall back to the plain Google link.
  if (!GOOGLE_PLACES_API_KEY) {
    return null;
  }

  const query = [name, address].filter(Boolean).join(" ").trim();

  if (!query) {
    return null;
  }

  const key = cacheKey({ latitude: lat, longitude: lng, name, address });
  const cached = cache.get(key);

  if (cached && cached.expires > Date.now()) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_PLACES_API_KEY,
        // Places API (New) rejects requests without a field mask.
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 1,
        locationBias: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 1000,
          },
        },
      }),
      signal: controller.signal,
      // Never let Next.js cache the raw response; we cache the parsed value.
      cache: "no-store",
    });

    if (!response.ok) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "Google Places lookup failed:",
          response.status,
          await response.text().catch(() => ""),
        );
      }
      cache.set(key, { expires: Date.now() + CACHE_TTL_MS, value: null });
      return null;
    }

    const data = await response.json();
    const place = Array.isArray(data.places) ? data.places[0] : null;

    const value =
      place && typeof place.rating === "number"
        ? {
            rating: place.rating,
            userRatingCount: place.userRatingCount || 0,
            googleMapsUri:
              place.googleMapsUri ||
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                query,
              )}`,
          }
        : null;

    cache.set(key, { expires: Date.now() + CACHE_TTL_MS, value });
    return value;
  } catch (error) {
    if (error?.name !== "AbortError") {
      console.warn("Google Places lookup error:", error?.message || error);
    }
    // Cache the miss briefly so a failing key doesn't hammer the API on every
    // request (the daily demo-key quota is small).
    cache.set(key, { expires: Date.now() + 60 * 60 * 1000, value: null });
    return null;
  } finally {
    clearTimeout(timer);
  }
}
