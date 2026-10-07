import { ImageResponse } from "next/og";
import { headers } from "next/headers";

function getIconImageUrl(logo) {
  if (!logo) return "";

  try {
    const url = new URL(logo);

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
    )}f_png,w_512,h_512,c_fill/${url.pathname.slice(
      uploadIndex + uploadMarker.length,
    )}`;

    return url.toString();
  } catch {
    return logo;
  }
}

/*
 * The tile behind the fallback letter is the tenant brand colour, which can
 * be white or black. Pick the letter colour from the tile so the glyph never
 * disappears. Mirrors getReadableColor in lib/utils (kept local so this route
 * does not pull the client-side helpers into the OG renderer).
 */
function readableOn(color) {
  const hex = String(color || "").replace("#", "");

  if (hex.length !== 6) return "#ffffff";

  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  const brightness = (r * 299 + g * 587 + b * 114) / 1000;

  return brightness < 150 ? "#ffffff" : "#0f172a";
}

export async function GET() {
  const requestHeaders = await headers();

  const host = requestHeaders.get("host") || "";
  const protocol = requestHeaders.get("x-forwarded-proto") || "https";

  const hostname = host.split(":")[0];

  let tenant = null;

  if (hostname.endsWith(".indocia.in") && hostname !== "www.indocia.in") {
    const slug = hostname.replace(".indocia.in", "");

    try {
      const response = await fetch(
        `${protocol}://${host}/api/tenant/${encodeURIComponent(slug)}`,
        {
          cache: "no-store",
        },
      );

      if (response.ok) {
        const data = await response.json();
        tenant = data?.tenant || null;
      }
    } catch (error) {
      console.error("Tenant 512 icon error:", error);
    }
  }

  const logo = getIconImageUrl(tenant?.logo || "");

  const primaryColor = tenant?.primaryColor || "#111827";

  const businessName = tenant?.name || "Indocia";

  const fallbackLetter = businessName.charAt(0).toUpperCase();

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: "50%",
        backgroundColor: primaryColor,
      }}
    >
      {logo ? (
        <img
          src={logo}
          width="512"
          height="512"
          alt=""
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : (
        <span
          style={{
            color: readableOn(primaryColor),
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: 280,
            fontWeight: 900,
            lineHeight: 1,
            letterSpacing: "-10px",
          }}
        >
          {fallbackLetter}
        </span>
      )}
    </div>,
    {
      width: 512,
      height: 512,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    },
  );
}
