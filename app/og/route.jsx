import { ImageResponse } from "next/og";

export const runtime = "nodejs";

/*
 * Dynamic social-share card: /og?title=Bakery Website in Delhi...
 * Referenced by openGraph/twitter images across the site.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get("title") || "Indocia").slice(0, 80);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background:
            "linear-gradient(135deg, #0c0a09 0%, #1c1917 55%, #292524 100%)",
          color: "#ffffff",
          fontFamily: "Inter, sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -140,
            right: -120,
            width: 460,
            height: 460,
            borderRadius: 460,
            background:
              "linear-gradient(135deg, rgba(249,115,22,0.55), rgba(217,70,239,0.45))",
            filter: "blur(10px)",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -180,
            left: -140,
            width: 420,
            height: 420,
            borderRadius: 420,
            background:
              "linear-gradient(135deg, rgba(244,63,94,0.4), rgba(249,115,22,0.25))",
            filter: "blur(10px)",
            display: "flex",
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 72,
              height: 72,
              borderRadius: 18,
              background:
                "linear-gradient(135deg, #f97316, #ec4899, #d946ef)",
              fontSize: 40,
              fontWeight: 800,
            }}
          >
            I
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 44,
              fontWeight: 800,
              letterSpacing: -1,
            }}
          >
            Indocia
          </div>
        </div>

        <div
          style={{
            display: "flex",
            fontSize: title.length > 46 ? 56 : 68,
            fontWeight: 800,
            lineHeight: 1.1,
            maxWidth: 1000,
            letterSpacing: -1.5,
          }}
        >
          {title}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 30,
            color: "rgba(255,255,255,0.65)",
            fontWeight: 600,
          }}
        >
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span>Your business, online in</span>
            <span style={{ color: "#f43f5e", fontWeight: 700 }}>60 seconds</span>
          </div>
          <div style={{ display: "flex" }}>indocia.in</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
