/* =========================================================
   GEO HELPER

   Zero-dependency country approximation for anonymous traffic.

   Our beacon collects the visitor's IANA timezone from
   `Intl.DateTimeFormat().resolvedOptions().timeZone` in the
   browser (no permission needed). Most zones map cleanly to one
   country, so we can label visitors with a country without
   shipping an IP geolocation database or calling an external
   service on the tracking hot path.

   City-level accuracy would need an IP geolocation source
   (MaxMind GeoLite2 or an API) - the raw client IP is stored on
   each event precisely so that can be plugged in later without a
   migration.
========================================================= */

const TIMEZONE_COUNTRY = {
  /* India & South Asia */
  "Asia/Kolkata": "India",
  "Asia/Kathmandu": "Nepal",
  "Asia/Dhaka": "Bangladesh",
  "Asia/Colombo": "Sri Lanka",
  "Asia/Karachi": "Pakistan",
  "Asia/Kabul": "Afghanistan",

  /* Middle East */
  "Asia/Dubai": "United Arab Emirates",
  "Asia/Riyadh": "Saudi Arabia",
  "Asia/Qatar": "Qatar",
  "Asia/Kuwait": "Kuwait",
  "Asia/Bahrain": "Bahrain",
  "Asia/Muscat": "Oman",
  "Asia/Jerusalem": "Israel",
  "Asia/Tehran": "Iran",
  "Asia/Baghdad": "Iraq",
  "Asia/Amman": "Jordan",
  "Asia/Beirut": "Lebanon",

  /* South-East & East Asia */
  "Asia/Jakarta": "Indonesia",
  "Asia/Singapore": "Singapore",
  "Asia/Kuala_Lumpur": "Malaysia",
  "Asia/Manila": "Philippines",
  "Asia/Bangkok": "Thailand",
  "Asia/Ho_Chi_Minh": "Vietnam",
  "Asia/Shanghai": "China",
  "Asia/Hong_Kong": "Hong Kong",
  "Asia/Taipei": "Taiwan",
  "Asia/Tokyo": "Japan",
  "Asia/Seoul": "South Korea",
  "Asia/Yangon": "Myanmar",

  /* North America */
  "America/Los_Angeles": "United States",
  "America/New_York": "United States",
  "America/Chicago": "United States",
  "America/Denver": "United States",
  "America/Phoenix": "United States",
  "America/Anchorage": "United States",
  "America/Honolulu": "United States",
  "America/Toronto": "Canada",
  "America/Vancouver": "Canada",
  "America/Montreal": "Canada",
  "America/Mexico_City": "Mexico",
  "America/Guatemala": "Guatemala",

  /* South America */
  "America/Sao_Paulo": "Brazil",
  "America/Argentina/Buenos_Aires": "Argentina",
  "America/Bogota": "Colombia",
  "America/Lima": "Peru",
  "America/Santiago": "Chile",
  "America/Caracas": "Venezuela",

  /* Europe */
  "Europe/London": "United Kingdom",
  "Europe/Paris": "France",
  "Europe/Berlin": "Germany",
  "Europe/Madrid": "Spain",
  "Europe/Rome": "Italy",
  "Europe/Amsterdam": "Netherlands",
  "Europe/Brussels": "Belgium",
  "Europe/Stockholm": "Sweden",
  "Europe/Zurich": "Switzerland",
  "Europe/Vienna": "Austria",
  "Europe/Dublin": "Ireland",
  "Europe/Lisbon": "Portugal",
  "Europe/Athens": "Greece",
  "Europe/Warsaw": "Poland",
  "Europe/Prague": "Czechia",
  "Europe/Helsinki": "Finland",
  "Europe/Oslo": "Norway",
  "Europe/Copenhagen": "Denmark",
  "Europe/Budapest": "Hungary",
  "Europe/Bucharest": "Romania",
  "Europe/Moscow": "Russia",
  "Europe/Kyiv": "Ukraine",
  "Europe/Istanbul": "Turkey",

  /* Africa */
  "Africa/Cairo": "Egypt",
  "Africa/Lagos": "Nigeria",
  "Africa/Nairobi": "Kenya",
  "Africa/Johannesburg": "South Africa",
  "Africa/Casablanca": "Morocco",
  "Africa/Accra": "Ghana",
  "Africa/Addis_Ababa": "Ethiopia",
  "Africa/Dar_es_Salaam": "Tanzania",

  /* Oceania */
  "Australia/Sydney": "Australia",
  "Australia/Melbourne": "Australia",
  "Australia/Brisbane": "Australia",
  "Australia/Perth": "Australia",
  "Pacific/Auckland": "New Zealand",
  "Pacific/Fiji": "Fiji",

  /* Other */
  "Etc/UTC": "UTC",
  UTC: "UTC",
};

/**
 * Best-effort country name for an IANA timezone string (e.g.
 * "Asia/Kolkata" -> "India"). Returns null for unknown zones.
 */
export function countryFromTimezone(timezone) {
  if (!timezone || typeof timezone !== "string") return null;

  const clean = timezone.trim();

  if (!clean) return null;

  return TIMEZONE_COUNTRY[clean] || null;
}

function cleanLocationHeader(value, maxLength = 100) {
  if (!value) return null;

  try {
    return decodeURIComponent(String(value)).trim().slice(0, maxLength) || null;
  } catch {
    return String(value).trim().slice(0, maxLength) || null;
  }
}

/**
 * Read approximate location supplied by a trusted edge proxy. Local
 * development and proxies without geolocation headers return null fields.
 */
export function locationFromRequest(request, timezone = null) {
  const headers = request?.headers;
  if (!headers)
    return { city: null, region: null, country: countryFromTimezone(timezone) };

  const city = cleanLocationHeader(
    headers.get("x-vercel-ip-city") || headers.get("cf-ipcity"),
  );
  const region = cleanLocationHeader(
    headers.get("x-vercel-ip-country-region") ||
      headers.get("cf-region") ||
      headers.get("x-geo-region"),
  );
  const countryCode = cleanLocationHeader(
    headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry"),
    3,
  );
  let country = countryFromTimezone(timezone);

  if (countryCode && /^[a-z]{2}$/i.test(countryCode)) {
    try {
      country =
        new Intl.DisplayNames(["en"], { type: "region" }).of(
          countryCode.toUpperCase(),
        ) || country;
    } catch {
      country = countryCode.toUpperCase();
    }
  }

  return { city, region, country };
}

/**
 * The client's first usable IP out of the standard proxy chain.
 * Trusts the left-most forwarded value unless x-real-ip is set.
 */
export function clientIpFromRequest(request) {
  try {
    const forwarded = request.headers.get("x-forwarded-for");

    if (forwarded) {
      const first = String(forwarded).split(",")[0]?.trim();

      if (first) return first.slice(0, 64);
    }

    const real = request.headers.get("x-real-ip");

    if (real) return String(real).trim().slice(0, 64);
  } catch {
    /* no headers access - ignore */
  }

  return null;
}
