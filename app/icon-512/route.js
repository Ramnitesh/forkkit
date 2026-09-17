import { ImageResponse } from "next/og";
import { headers } from "next/headers";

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

  const logo = tenant?.logo || "";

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
            color: "#ffffff",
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
    },
  );
}
