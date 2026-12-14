import { ImageResponse } from "next/og";
import { headers } from "next/headers";

import { getTenantIconImageUrl } from "@/lib/business/tenant-icon-image";
import { getReadableColor } from "@/lib/utils";

export const size = {
  width: 128,
  height: 128,
};

export const contentType = "image/png";

export default async function TenantIcon({ params }) {
  const { slug } = await params;

  let tenant = null;

  try {
    const requestHeaders = await headers();

    const host = requestHeaders.get("host");
    const protocol = requestHeaders.get("x-forwarded-proto") || "https";

    if (host) {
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
    }
  } catch (error) {
    console.error("Tenant favicon error:", error);
  }

  const logo = getTenantIconImageUrl(tenant?.logo || "", size.width);

  const primaryColor = tenant?.primaryColor || "#111827";

  const businessName = tenant?.name || slug || "I";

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
          alt=""
          width="128"
          height="128"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : (
        <span
          style={{
            color: getReadableColor(primaryColor),
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: 68,
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: "-2px",
          }}
        >
          {fallbackLetter}
        </span>
      )}
    </div>,
    {
      ...size,
    },
  );
}
