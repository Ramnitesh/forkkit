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

const generateMenuPoster = async ({ storefrontUrl, tenant, purpose }) => {
  const canvas = document.createElement("canvas");

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas is not supported");
  }

  /* -------------------------------------------------------
     Canvas
  ------------------------------------------------------- */

  const W = 1080;

  // Review poster is slightly taller than menu poster
  // to accommodate the review content.
  const H = purpose === "review" ? 1250 : 1200;

  canvas.width = W;
  canvas.height = H;

  /* -------------------------------------------------------
     Theme colors
  ------------------------------------------------------- */

  const primaryColor = tenant?.primaryColor || "#0788C9";

  const secondaryColor = tenant?.accentColor || "#C99A5B";

  const backgroundColor = tenant?.backgroundColor || "#FFFFFF";

  /*
   * Review QR = ALWAYS BLACK
   *
   * Normal menu QR = tenant primary color
   */
  const qrColor = purpose === "review" ? "#000000" : primaryColor;

  /* =======================================================
     GOOGLE REVIEW POSTER
  ======================================================= */

  if (purpose === "review") {
    const reviewW = 1080;
    const reviewH = 1250;

    canvas.width = reviewW;
    canvas.height = reviewH;

    const centerX = reviewW / 2;

    /* =======================================================
     BACKGROUND
  ======================================================= */

    ctx.fillStyle = "#efefef";
    ctx.fillRect(0, 0, reviewW, reviewH);

    /* =======================================================
     CARD
  ======================================================= */

    const cardX = 70;
    const cardY = 70;
    const cardW = reviewW - cardX * 2;
    const cardH = reviewH - 120;

    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#d9d9d9";
    ctx.lineWidth = 6;

    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 42);

    ctx.fill();
    ctx.stroke();

    /* =======================================================
     QR CODE

     IMPORTANT:
     Use NORMAL SQUARE QR modules.
     Do NOT use drawStyledQRCode().
  ======================================================= */

    const qrSize = 560;
    const qrX = centerX - qrSize / 2;
    const qrY = 150;

    // White quiet zone
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(qrX - 25, qrY - 25, qrSize + 50, qrSize + 50);

    const qr = QRCode.create(storefrontUrl, {
      errorCorrectionLevel: "H",
    });

    const moduleCount = qr.modules.size;
    const modules = qr.modules.data;

    // Keep modules perfectly square
    const cellSize = qrSize / moduleCount;

    ctx.fillStyle = "#222222";

    for (let row = 0; row < moduleCount; row++) {
      for (let col = 0; col < moduleCount; col++) {
        const index = row * moduleCount + col;

        if (!modules[index]) continue;

        const x = Math.round(qrX + col * cellSize);
        const y = Math.round(qrY + row * cellSize);

        const nextX = Math.round(qrX + (col + 1) * cellSize);

        const nextY = Math.round(qrY + (row + 1) * cellSize);

        // EXACT SQUARE MODULE
        ctx.fillRect(x, y, nextX - x, nextY - y);
      }
    }

    /* =======================================================
     STARS
  ======================================================= */

    const star = (cx, cy, outer, inner) => {
      ctx.beginPath();

      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI / 2;

        const radius = i % 2 === 0 ? outer : inner;

        const x = cx + Math.cos(angle) * radius;

        const y = cy + Math.sin(angle) * radius;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }

      ctx.closePath();
      ctx.fill();
    };

    ctx.fillStyle = "#f6b700";

    const starY = 755;

    [-240, -120, 0, 120, 240].forEach((offset) => {
      star(centerX + offset, starY, 38, 19);
    });

    /* =======================================================
     TEXT
  ======================================================= */

    ctx.fillStyle = "#1a1a1a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.font = "italic 44px Georgia";

    ctx.fillText("Scan to review us on", centerX, 825);

    /* =======================================================
     GOOGLE
  ======================================================= */

    const googleFontSize = 145;

    ctx.font = `900 ${googleFontSize}px Arial`;

    const googleLetters = [
      {
        char: "G",
        color: "#4285F4",
      },
      {
        char: "o",
        color: "#EA4335",
      },
      {
        char: "o",
        color: "#FBBC05",
      },
      {
        char: "g",
        color: "#4285F4",
      },
      {
        char: "l",
        color: "#34A853",
      },
      {
        char: "e",
        color: "#EA4335",
      },
    ];

    const letterSpacing = 4;

    const letterWidths = googleLetters.map(
      ({ char }) => ctx.measureText(char).width,
    );

    const totalGoogleWidth =
      letterWidths.reduce((sum, width) => sum + width, 0) +
      letterSpacing * (googleLetters.length - 1);

    let currentX = centerX - totalGoogleWidth / 2;

    ctx.textAlign = "left";

    googleLetters.forEach(({ char, color }, index) => {
      ctx.fillStyle = color;

      ctx.fillText(char, currentX, 935);

      currentX += letterWidths[index] + letterSpacing;
    });

    /* =======================================================
     FOOTER
  ======================================================= */

    ctx.textAlign = "center";
    ctx.fillStyle = "#5d5d5d";

    ctx.font = "italic 32px Georgia";

    ctx.fillText("Thank you for your feedback ❤️", centerX, 1080);

    return canvas.toDataURL("image/png");
  }

  /* =======================================================
     NORMAL MENU POSTER
  ======================================================= */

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

  /*
   * Reduced from 640 to 600
   * to reduce vertical empty space.
   */

  const qrSize = 600;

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

    /* Horizontal */

    ctx.moveTo(x, y);

    ctx.lineTo(x + cornerSize * horizontalDirection, y);

    /* Vertical */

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

  const logoSize = 130;

  const logoRadius = logoSize / 2;

  const logoGap = 14;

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

    color: primaryColor,

    background: "#FFFFFF",

    centerLogo: {
      x: centerX,
      y: centerY,
      radius: centerExclusionRadius,
    },
  });

  /* =======================================================
     CENTER LOGO WHITE BUFFER
  ======================================================= */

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
     TENANT LOGO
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
       * Clip tenant image
       * into circular logo.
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

  /*
   * QR frame ends around 890.
   * Keep slug close to it.
   */

  if (slug) {
    ctx.fillStyle = backgroundColor;

    ctx.font = "bold 38px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "top";

    ctx.fillText(`/${slug}`, W / 2, 900);
  }

  /* =======================================================
     STOREFRONT NAME
  ======================================================= */

  const storeName = tenant?.name;

  if (storeName) {
    ctx.fillStyle = backgroundColor;

    ctx.font = "bold 32px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "top";

    ctx.fillText(storeName, W / 2, 950);
  }

  /* =======================================================
     FOOTER
  ======================================================= */

  ctx.fillStyle = backgroundColor;

  ctx.textAlign = "center";

  ctx.textBaseline = "top";

  ctx.font = "bold 28px Arial";

  ctx.fillText("Scan to explore our menu", W / 2, 1010);

  ctx.font = "20px Arial";

  ctx.fillText("Fresh • Delicious • Made with ❤️", W / 2, 1050);

  /* =======================================================
     RETURN PNG
  ======================================================= */

  return canvas.toDataURL("image/png");
};

/* =========================================================
   COMPONENT
========================================================= */

export default function DownloadMenuQR({
  storefrontUrl,
  tenant,
  purpose = "menu",
}) {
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
          purpose,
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
  }, [storefrontUrl, tenant, purpose]);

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

    link.download = `${safeName}-${purpose === "review" ? "google-review" : "menu"}-qr.png`;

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
              alt={`QR ${purpose === "review" ? "for Google reviews" : "menu"} for ${tenant?.name || "store"}`}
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

        {loading ? "Generating..." : "Download QR"}
      </Button>
    </div>
  );
}
