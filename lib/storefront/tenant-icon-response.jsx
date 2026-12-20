import { ImageResponse } from "next/og";

/*
 * The store's 180px icon tile. `rounded` gives it slightly rounded corners
 * with transparent outside them, for browser tabs. The home-screen (apple)
 * icon stays square and full-bleed because iOS rounds it itself and would
 * paint transparent corners black.
 */
export function tenantIconResponse({
  logo,
  primaryColor,
  letter,
  textColor,
  fit = "cover",
  rounded = false,
}) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        backgroundColor: primaryColor,
        borderRadius: rounded ? 40 : 0,
      }}
    >
      {logo ? (
        <img
          src={logo}
          alt=""
          width="180"
          height="180"
          style={{ width: "100%", height: "100%", objectFit: fit }}
        />
      ) : (
        <span
          style={{
            color: textColor,
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: 96,
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: "-2px",
          }}
        >
          {letter}
        </span>
      )}
    </div>,
    {
      width: 180,
      height: 180,
      headers: { "Cache-Control": "public, max-age=3600" },
    },
  );
}
