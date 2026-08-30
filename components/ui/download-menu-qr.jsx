"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/* =========================================================
   DRAW STYLED QR CODE
========================================================= */

const drawStyledQRCode = ({
  ctx,
  value,
  x,
  y,
  size,
  color = "#0788C9",
  background = "#FFFFFF",

  /*
   * Optional center logo exclusion zone.
   *
   * The QR modules inside this circular area
   * will NOT be drawn.
   */
  centerLogo = null,
}) => {
  if (!value) {
    return;
  }

  const qr = QRCode.create(value, {
    errorCorrectionLevel: "H",
  });

  const moduleCount = qr.modules.size;
  const modules = qr.modules.data;

  /*
   * QR quiet zone
   */
  const quietZone = 4;

  const totalModules = moduleCount + quietZone * 2;

  const cellSize = size / totalModules;

  const qrX = x + quietZone * cellSize;
  const qrY = y + quietZone * cellSize;

  /* -------------------------------------------------------
     Background
  ------------------------------------------------------- */

  ctx.fillStyle = background;

  ctx.fillRect(x, y, size, size);

  /* -------------------------------------------------------
     Helpers
  ------------------------------------------------------- */

  const isDark = (row, col) => {
    if (row < 0 || row >= moduleCount || col < 0 || col >= moduleCount) {
      return false;
    }

    return modules[row * moduleCount + col] === 1;
  };

  const isFinderArea = (row, col) => {
    // Top-left
    if (row < 7 && col < 7) {
      return true;
    }

    // Top-right
    if (row < 7 && col >= moduleCount - 7) {
      return true;
    }

    // Bottom-left
    if (row >= moduleCount - 7 && col < 7) {
      return true;
    }

    return false;
  };

  /* =======================================================
     CENTER LOGO EXCLUSION
  ======================================================= */

  const isInsideCenterLogo = (centerX, centerY) => {
    if (!centerLogo) {
      return false;
    }

    const dx = centerX - centerLogo.x;
    const dy = centerY - centerLogo.y;

    const distance = Math.sqrt(dx * dx + dy * dy);

    /*
     * Keep QR dots completely away from the logo.
     *
     * The radius supplied here already includes:
     *
     * logo radius
     * + white safety gap
     * + QR dot radius
     *
     * This prevents dots from touching the logo.
     */
    return distance <= centerLogo.radius;
  };

  /* -------------------------------------------------------
     Draw normal QR modules
  ------------------------------------------------------- */

  ctx.fillStyle = color;

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (!isDark(row, col)) {
        continue;
      }

      /*
       * Finder patterns are drawn separately.
       */
      if (isFinderArea(row, col)) {
        continue;
      }

      const centerX = qrX + col * cellSize + cellSize / 2;

      const centerY = qrY + row * cellSize + cellSize / 2;

      /*
       * IMPORTANT:
       *
       * Skip QR modules around the center logo.
       *
       * This creates a real empty circular area
       * instead of simply drawing the logo over the QR.
       */
      if (isInsideCenterLogo(centerX, centerY)) {
        continue;
      }

      /*
       * Slightly smaller circles create
       * the dotted QR appearance.
       */
      const radius = cellSize * 0.43;

      ctx.beginPath();

      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);

      ctx.fill();
    }
  }

  /* =======================================================
     FINDER PATTERN
  ======================================================= */

  const drawFinderPattern = (moduleX, moduleY) => {
    const centerX = qrX + (moduleX + 3.5) * cellSize;

    const centerY = qrY + (moduleY + 3.5) * cellSize;

    /*
     * Outer dark circle
     */
    ctx.fillStyle = color;

    ctx.beginPath();

    ctx.arc(centerX, centerY, cellSize * 3.5, 0, Math.PI * 2);

    ctx.fill();

    /*
     * White middle circle
     */
    ctx.fillStyle = background;

    ctx.beginPath();

    ctx.arc(centerX, centerY, cellSize * 2.15, 0, Math.PI * 2);

    ctx.fill();

    /*
     * Dark center circle
     */
    ctx.fillStyle = color;

    ctx.beginPath();

    ctx.arc(centerX, centerY, cellSize * 1.15, 0, Math.PI * 2);

    ctx.fill();
  };

  /* -------------------------------------------------------
     Finder positions
  ------------------------------------------------------- */

  drawFinderPattern(0, 0);

  drawFinderPattern(moduleCount - 7, 0);

  drawFinderPattern(0, moduleCount - 7);
};

/* =========================================================
   GENERATE MENU POSTER
========================================================= */

const generateMenuPoster = async ({ storefrontUrl, tenant }) => {
  const canvas = document.createElement("canvas");

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas is not supported");
  }

  /* -------------------------------------------------------
     Canvas
  ------------------------------------------------------- */

  const W = 1080;
  const H = 1080;

  canvas.width = W;
  canvas.height = H;

  /* -------------------------------------------------------
     Theme colors
  ------------------------------------------------------- */

  const primaryColor = tenant?.primaryColor || "#0788C9";

  const secondaryColor = tenant?.accentColor || "#C99A5B";

  const backgroundColor = tenant?.backgroundColor || "#FFFFFF";

  const qrColor = primaryColor;

  /* -------------------------------------------------------
     Background
  ------------------------------------------------------- */

  ctx.fillStyle = backgroundColor;

  ctx.fillRect(0, 0, W, H);

  /* -------------------------------------------------------
     Grid
  ------------------------------------------------------- */

  ctx.strokeStyle = primaryColor;

  ctx.globalAlpha = 0.12;

  ctx.lineWidth = 2;

  for (let x = 0; x <= W; x += 60) {
    ctx.beginPath();

    ctx.moveTo(x, 0);

    ctx.lineTo(x, H);

    ctx.stroke();
  }

  for (let y = 0; y <= H; y += 60) {
    ctx.beginPath();

    ctx.moveTo(0, y);

    ctx.lineTo(W, y);

    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  /* -------------------------------------------------------
     Bottom section
  ------------------------------------------------------- */

  ctx.fillStyle = primaryColor;

  ctx.fillRect(0, 700, W, H - 700);

  /* -------------------------------------------------------
     Header
  ------------------------------------------------------- */

  ctx.textAlign = "center";

  ctx.textBaseline = "top";

  ctx.fillStyle = primaryColor;

  ctx.font = "bold italic 110px Georgia";

  ctx.fillText("Scan Here", W / 2, 40);

  ctx.font = "italic 76px Georgia";

  ctx.fillText("for the Menu", W / 2, 160);

  /* -------------------------------------------------------
     Sparkle
  ------------------------------------------------------- */

  const sparkle = (x, y, size) => {
    ctx.fillStyle = secondaryColor;

    ctx.beginPath();

    ctx.moveTo(x, y - size * 2);

    ctx.lineTo(x + size * 0.3, y - size * 0.3);

    ctx.lineTo(x + size * 2, y);

    ctx.lineTo(x + size * 0.3, y + size * 0.3);

    ctx.lineTo(x, y + size * 2);

    ctx.lineTo(x - size * 0.3, y + size * 0.3);

    ctx.lineTo(x - size * 2, y);

    ctx.lineTo(x - size * 0.3, y - size * 0.3);

    ctx.closePath();

    ctx.fill();
  };

  sparkle(150, 710, 20);
  sparkle(930, 710, 18);
  sparkle(250, 1010, 12);

  /* =======================================================
     QR CODE
  ======================================================= */

  const qrSize = 640;

  const qrX = (W - qrSize) / 2;

  const qrY = 250;

  /* -------------------------------------------------------
     QR Frame
  ------------------------------------------------------- */

  const framePadding = 20;

  const frameX = qrX - framePadding;

  const frameY = qrY - framePadding;

  const frameSize = qrSize + framePadding * 2;

  ctx.fillStyle = backgroundColor;

  ctx.beginPath();

  ctx.roundRect(frameX, frameY, frameSize, frameSize, 18);

  ctx.fill();

  /* -------------------------------------------------------
     L Shape Corners
  ------------------------------------------------------- */

  const cornerSize = 55;

  const cornerLineWidth = 10;

  const drawCorner = (x, y, horizontalDirection, verticalDirection) => {
    ctx.strokeStyle = secondaryColor;

    ctx.lineWidth = cornerLineWidth;

    ctx.lineCap = "round";

    ctx.lineJoin = "round";

    ctx.beginPath();

    /*
     * Horizontal
     */
    ctx.moveTo(x, y);

    ctx.lineTo(x + cornerSize * horizontalDirection, y);

    /*
     * Vertical
     */
    ctx.moveTo(x, y);

    ctx.lineTo(x, y + cornerSize * verticalDirection);

    ctx.stroke();
  };

  /* Top Left */
  drawCorner(frameX + 5, frameY + 5, 1, 1);

  /* Top Right */
  drawCorner(frameX + frameSize - 5, frameY + 5, -1, 1);

  /* Bottom Left */
  drawCorner(frameX + 5, frameY + frameSize - 5, 1, -1);

  /* Bottom Right */
  drawCorner(frameX + frameSize - 5, frameY + frameSize - 5, -1, -1);

  /* =======================================================
     CENTER LOGO POSITION
  ======================================================= */

  const centerX = W / 2;

  const centerY = qrY + qrSize / 2;

  /*
   * Actual blue logo diameter.
   */
  const logoSize = 130;

  const logoRadius = logoSize / 2;

  /*
   * White safety gap around the logo.
   *
   * Increase this if you want even more separation.
   */
  const logoGap = 14;

  /*
   * QR dots have a radius of roughly:
   *
   * cellSize * 0.43
   *
   * We add an additional safety margin so
   * the dots cannot visually touch the logo.
   *
   * The QR module count is usually around 29-41,
   * so this gives us a comfortable gap.
   */
  const estimatedCellSize = qrSize / (41 + 8);

  const dotSafety = estimatedCellSize * 0.5;

  const centerExclusionRadius = logoRadius + logoGap + dotSafety;

  /* =======================================================
     DRAW STYLED QR
  ======================================================= */

  drawStyledQRCode({
    ctx,
    value: storefrontUrl,
    x: qrX,
    y: qrY,
    size: qrSize,
    color: qrColor,
    background: "#FFFFFF",

    /*
     * Reserve circular area for logo.
     */
    centerLogo: {
      x: centerX,
      y: centerY,
      radius: centerExclusionRadius,
    },
  });

  /* =======================================================
     CENTER LOGO WHITE BUFFER
  ======================================================= */

  /*
   * This is important.
   *
   * We draw a white circle slightly larger than
   * the actual logo. This guarantees a clean
   * white separation between QR dots and logo.
   */
  const whiteBufferRadius = logoRadius + logoGap;

  ctx.fillStyle = "#FFFFFF";

  ctx.beginPath();

  ctx.arc(centerX, centerY, whiteBufferRadius, 0, Math.PI * 2);

  ctx.fill();

  /* =======================================================
     CENTER LOGO CIRCLE
  ======================================================= */

  ctx.fillStyle = primaryColor;

  ctx.beginPath();

  ctx.arc(centerX, centerY, logoRadius, 0, Math.PI * 2);

  ctx.fill();

  /* =======================================================
     TENANT LOGO / NAME
  ======================================================= */

  let logoLoaded = false;

  if (tenant?.logo) {
    try {
      const logoImage = new Image();

      /*
       * Must be set BEFORE src.
       */
      logoImage.crossOrigin = "anonymous";

      await new Promise((resolve, reject) => {
        logoImage.onload = resolve;

        logoImage.onerror = reject;

        logoImage.src = tenant.logo;
      });

      const padding = 12;

      const maxLogoSize = logoSize - padding * 2;

      const scale = Math.min(
        maxLogoSize / logoImage.width,
        maxLogoSize / logoImage.height,
      );

      const drawWidth = logoImage.width * scale;

      const drawHeight = logoImage.height * scale;

      const logoX = centerX - drawWidth / 2;

      const logoY = centerY - drawHeight / 2;

      /*
       * Clip the tenant image into the
       * circular center logo.
       */
      ctx.save();

      ctx.beginPath();

      ctx.arc(centerX, centerY, maxLogoSize / 2, 0, Math.PI * 2);

      ctx.clip();

      ctx.drawImage(logoImage, logoX, logoY, drawWidth, drawHeight);

      ctx.restore();

      logoLoaded = true;
    } catch (error) {
      console.warn(
        "Tenant logo could not be loaded. Using tenant name instead.",
        error,
      );

      logoLoaded = false;
    }
  }

  /* =======================================================
     FALLBACK TENANT NAME
  ======================================================= */

  if (!logoLoaded) {
    const tenantName = tenant?.name || "MENU";

    ctx.fillStyle = backgroundColor;

    ctx.textAlign = "center";

    ctx.textBaseline = "middle";

    const maxTextWidth = logoSize - 20;

    let fontSize = 24;

    while (fontSize > 10) {
      ctx.font = `bold ${fontSize}px Arial`;

      if (ctx.measureText(tenantName).width <= maxTextWidth) {
        break;
      }

      fontSize--;
    }

    ctx.fillText(tenantName, centerX, centerY - 10);

    ctx.font = "bold 10px Arial";

    ctx.fillText("ONLINE", centerX, centerY + 20);
  }

  /* =======================================================
     STOREFRONT SLUG
  ======================================================= */

  const slug = tenant?.slug;

  if (slug) {
    ctx.fillStyle = primaryColor;

    ctx.font = "bold 38px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "top";

    ctx.fillText(`/${slug}`, W / 2, 910);
  }

  /* =======================================================
     STOREFRONT NAME
  ======================================================= */

  const storeName = tenant?.name;

  if (storeName) {
    ctx.fillStyle = primaryColor;

    ctx.font = "bold 32px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "top";

    ctx.fillText(storeName, W / 2, 955);
  }

  /* =======================================================
     FOOTER
  ======================================================= */

  ctx.fillStyle = backgroundColor;

  ctx.textAlign = "center";

  ctx.textBaseline = "top";

  ctx.font = "bold 28px Arial";

  ctx.fillText(
    storefrontUrl?.replace(/^https?:\/\/?/, "") || "Menu",
    W / 2,
    990,
  );

  ctx.font = "20px Arial";

  ctx.fillText("Fresh • Delicious • Made with ❤️", W / 2, 1030);

  /* =======================================================
     RETURN PNG
  ======================================================= */

  return canvas.toDataURL("image/png");
};

/* =========================================================
   COMPONENT
========================================================= */

export default function DownloadMenuQR({ storefrontUrl, tenant }) {
  const [posterUrl, setPosterUrl] = useState("");

  const [loading, setLoading] = useState(false);

  /* -------------------------------------------------------
     Generate Poster
  ------------------------------------------------------- */

  useEffect(() => {
    if (!storefrontUrl) {
      setPosterUrl("");

      return;
    }

    let cancelled = false;

    const generate = async () => {
      try {
        setLoading(true);

        const result = await generateMenuPoster({
          storefrontUrl,
          tenant,
        });

        if (!cancelled) {
          setPosterUrl(result);
        }
      } catch (error) {
        console.error("Failed to generate menu QR:", error);

        if (!cancelled) {
          setPosterUrl("");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    generate();

    return () => {
      cancelled = true;
    };
  }, [storefrontUrl, tenant]);

  /* -------------------------------------------------------
     Download
  ------------------------------------------------------- */

  const handleDownload = () => {
    if (!posterUrl) {
      return;
    }

    const link = document.createElement("a");

    const safeName = tenant?.name
      ? tenant.name.replace(/[^a-z0-9]/gi, "-").toLowerCase()
      : "menu";

    link.download = `${safeName}-menu-qr.png`;

    link.href = posterUrl;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);
  };

  /* -------------------------------------------------------
     UI
  ------------------------------------------------------- */

  return (
    <div className="space-y-4">
      {/* Poster Preview */}

      <div className="flex justify-center">
        {loading ? (
          <div
            className="
              flex
              aspect-square
              w-full
              max-w-[400px]
              items-center
              justify-center
              rounded-xl
              border
              bg-muted
            "
          >
            <p className="text-sm text-muted-foreground">
              Generating QR poster...
            </p>
          </div>
        ) : posterUrl ? (
          <div
            className="
              w-full
              max-w-[400px]
              overflow-hidden
              rounded-xl
              border
              bg-white
              shadow-sm
            "
          >
            <img
              src={posterUrl}
              alt={`QR menu for ${tenant?.name || "store"}`}
              className="
                block
                h-auto
                w-full
              "
            />
          </div>
        ) : (
          <div
            className="
              flex
              aspect-square
              w-full
              max-w-[400px]
              items-center
              justify-center
              rounded-xl
              border
              bg-muted
            "
          >
            <p className="text-sm text-muted-foreground">
              QR preview unavailable
            </p>
          </div>
        )}
      </div>

      {/* Download Button */}

      <Button
        type="button"
        onClick={handleDownload}
        disabled={!posterUrl || loading}
        className="w-full"
        style={{
          backgroundColor: tenant?.primaryColor || undefined,
        }}
      >
        <Download className="mr-2 h-4 w-4" />

        {loading ? "Generating..." : "Download Menu QR"}
      </Button>
    </div>
  );
}
