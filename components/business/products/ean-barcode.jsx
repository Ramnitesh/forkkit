"use client";

import { eanBarcodeData } from "./barcode";

export function EanBarcode({ value, className = "", compact = false }) {
  const { code, bits, guard } = eanBarcodeData(value);
  return (
    <svg
      viewBox="-10 0 115 48"
      role="img"
      aria-label={`EAN-13 barcode ${code}`}
      className={`w-full ${className}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
    >
      <rect x="-10" width="115" height="48" fill="white" />
      {[...bits].map((bit, index) =>
        bit === "1" ? (
          <rect
            key={index}
            x={index}
            y="0"
            width="1"
            height={guard.has(index) ? 39 : 34}
            fill="currentColor"
          />
        ) : null,
      )}
      {!compact && (
        <text
          x="47.5"
          y="46"
          textAnchor="middle"
          fontSize="7"
          letterSpacing="2"
          fill="currentColor"
        >
          {code}
        </text>
      )}
    </svg>
  );
}
