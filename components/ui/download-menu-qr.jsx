"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Share, Copy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCallback } from "react";
import { getReadableTextColor } from "@/lib/utils";

/* =========================================================
   DRAW STYLED QR CODE
========================================================= */

const drawStyledQRCode = ({
  ctx,
  value,
  x,
  y,
  size,
  color = "#222222",
  background = "#FFFFFF",
  centerLogo = null,
}) => {
  if (!value) return;

  const qr = QRCode.create(value, {
    errorCorrectionLevel: "H",
  });

  const moduleCount = qr.modules.size;
  const modules = qr.modules.data;

  const quietZone = 4;
  const totalModules = moduleCount + quietZone * 2;
  const cellSize = size / totalModules;

  const qrX = x + quietZone * cellSize;
  const qrY = y + quietZone * cellSize;

  ctx.fillStyle = background;

  ctx.fillRect(x, y, size, size);

  const isDark = (row, col) => {
    if (row < 0 || row >= moduleCount || col < 0 || col >= moduleCount) {
      return false;
    }

    return modules[row * moduleCount + col] === 1;
  };

  const isFinderArea = (row, col) => {
    if (row < 7 && col < 7) {
      return true;
    }

    if (row < 7 && col >= moduleCount - 7) {
      return true;
    }

    if (row >= moduleCount - 7 && col < 7) {
      return true;
    }

    return false;
  };

  const isInsideCenterLogo = (centerX, centerY) => {
    if (!centerLogo) return false;

    const dx = centerX - centerLogo.x;
    const dy = centerY - centerLogo.y;

    return Math.sqrt(dx * dx + dy * dy) <= centerLogo.radius;
  };

  /* =======================================================
     QR MODULES
  ======================================================= */

  ctx.fillStyle = color;

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (!isDark(row, col)) {
        continue;
      }

      if (isFinderArea(row, col)) {
        continue;
      }

      const centerX = qrX + col * cellSize + cellSize / 2;

      const centerY = qrY + row * cellSize + cellSize / 2;

      if (isInsideCenterLogo(centerX, centerY)) {
        continue;
      }

      const radius = cellSize * 0.42;

      ctx.beginPath();

      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);

      ctx.fill();
    }
  }

  /* =======================================================
     FINDER PATTERNS
  ======================================================= */

  const drawFinderPattern = (moduleX, moduleY) => {
    const centerX = qrX + (moduleX + 3.5) * cellSize;

    const centerY = qrY + (moduleY + 3.5) * cellSize;

    ctx.fillStyle = color;

    ctx.beginPath();

    ctx.arc(centerX, centerY, cellSize * 3.5, 0, Math.PI * 2);

    ctx.fill();

    ctx.fillStyle = background;

    ctx.beginPath();

    ctx.arc(centerX, centerY, cellSize * 2.15, 0, Math.PI * 2);

    ctx.fill();

    ctx.fillStyle = color;

    ctx.beginPath();

    ctx.arc(centerX, centerY, cellSize * 1.15, 0, Math.PI * 2);

    ctx.fill();
  };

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

  const W = 1080;

  /*
   * Review poster is intentionally shorter now.
   * This removes the excessive blank space below
   * the Google logo.
   */
  const H = purpose === "review" ? 1120 : 1200;

  canvas.width = W;
  canvas.height = H;

  const primaryColor = getReadableTextColor(tenant?.primaryColor) || "#0788C9";

  const secondaryColor = tenant?.accentColor || "#C99A5B";

  const backgroundColor = tenant?.backgroundColor || "#FFFFFF";

  /* =======================================================
     GOOGLE REVIEW POSTER
  ======================================================= */

  if (purpose === "review") {
    const reviewW = 1080;
    const reviewH = 1120;

    canvas.width = reviewW;
    canvas.height = reviewH;

    const centerX = reviewW / 2;

    /* =====================================================
       REVIEW COLORS
    ===================================================== */

    const warmBackground = "#F7F0E5";

    const cardBackground = "#FFFDF8";

    const warmBorder = "#E5D5BF";

    const darkText = "#29251F";

    const mutedText = "#756E64";

    const amber = "#E4A928";

    const softOrange = "#E98B4A";

    const qrColor = "#29251F";

    const googleBlue = "#4285F4";

    const googleRed = "#EA4335";

    const googleYellow = "#FBBC05";

    const googleGreen = "#34A853";

    /* =====================================================
       BACKGROUND
    ===================================================== */

    ctx.fillStyle = warmBackground;

    ctx.fillRect(0, 0, reviewW, reviewH);

    /* =====================================================
       SUBTLE SUNRISE DECORATION
    ===================================================== */

    ctx.save();

    ctx.globalAlpha = 0.045;

    ctx.fillStyle = softOrange;

    ctx.beginPath();

    ctx.arc(reviewW - 90, 90, 180, 0, Math.PI * 2);

    ctx.fill();

    ctx.fillStyle = amber;

    ctx.beginPath();

    ctx.arc(80, reviewH - 70, 160, 0, Math.PI * 2);

    ctx.fill();

    ctx.restore();

    /* =====================================================
       CARD
    ===================================================== */

    /*
     * Reduced outer frame height and balanced margins.
     */
    const cardX = 60;
    const cardY = 35;

    const cardW = reviewW - cardX * 2;

    const cardH = reviewH - cardY * 2;

    ctx.fillStyle = cardBackground;

    ctx.strokeStyle = warmBorder;

    ctx.lineWidth = 4;

    ctx.beginPath();

    ctx.roundRect(cardX, cardY, cardW, cardH, 42);

    ctx.fill();
    ctx.stroke();

    /* =====================================================
       INNER BORDER
    ===================================================== */

    ctx.strokeStyle = amber;

    ctx.globalAlpha = 0.16;

    ctx.lineWidth = 2;

    ctx.beginPath();

    ctx.roundRect(cardX + 17, cardY + 17, cardW - 34, cardH - 34, 31);

    ctx.stroke();

    ctx.globalAlpha = 1;

    /* =====================================================
       TEXT METRICS
    ===================================================== */

    const getTextMetrics = (text, font) => {
      ctx.font = font;

      const metrics = ctx.measureText(text);

      const fontSize = parseInt(font, 10) || 30;

      const ascent = metrics.actualBoundingBoxAscent || fontSize * 0.78;

      const descent = metrics.actualBoundingBoxDescent || fontSize * 0.22;

      return {
        width: metrics.width,
        height: ascent + descent,
        ascent,
        descent,
      };
    };

    const drawCenteredText = ({ text, font, fillStyle, top }) => {
      const metrics = getTextMetrics(text, font);

      ctx.font = font;

      ctx.fillStyle = fillStyle;

      ctx.textAlign = "center";

      ctx.textBaseline = "alphabetic";

      ctx.fillText(text, centerX, top + metrics.ascent);

      return {
        top,
        bottom: top + metrics.height,
        height: metrics.height,
      };
    };

    /* =====================================================
       CONTENT STACK
    ===================================================== */

    /*
     * The complete content stack is kept together and
     * centered vertically inside the card.
     *
     * This is the important change:
     * instead of starting at a fixed top and leaving
     * unused space at the bottom, the stack is positioned
     * from its total visual height.
     */

    const tenantName = tenant?.name || "Our Business";

    let tenantFontSize = 56;

    while (tenantFontSize > 30) {
      ctx.font = `700 ${tenantFontSize}px Arial`;

      if (ctx.measureText(tenantName).width <= cardW - 100) {
        break;
      }

      tenantFontSize--;
    }

    /*
     * Approximate visual stack height.
     *
     * Header
     * + accent
     * + headline
     * + QR panel
     * + stars
     * + CTA
     * + Google logo
     */
    const businessHeight = tenantFontSize * 0.82;

    const accentHeight = 5;

    const headlineHeight = 30 * 0.9;

    const qrPanelHeight = 455 + 25 * 2;

    const starsHeight = 56;

    const enjoyedHeight = 34 * 0.9;

    const feedbackHeight = 27 * 0.9;

    const scanHeight = 28 * 0.9;

    const googleHeight = 64 * 0.9;

    const stackHeight =
      businessHeight +
      14 +
      accentHeight +
      24 +
      headlineHeight +
      27 +
      qrPanelHeight +
      34 +
      starsHeight +
      25 +
      enjoyedHeight +
      8 +
      feedbackHeight +
      23 +
      scanHeight +
      10 +
      googleHeight;

    /*
     * Equal vertical breathing room.
     *
     * Slightly more visual weight is given to the bottom
     * by using a very small optical adjustment.
     */
    const availableHeight = cardH - 80;

    const verticalOffset = Math.max(0, (availableHeight - stackHeight) / 2);

    let currentTop = cardY + 40 + verticalOffset;

    /* =====================================================
       BUSINESS NAME
    ===================================================== */

    const businessItem = drawCenteredText({
      text: tenantName,
      font: `700 ${tenantFontSize}px Arial`,
      fillStyle: darkText,
      top: currentTop,
    });

    currentTop = businessItem.bottom + 14;

    /* =====================================================
       BRAND ACCENT
    ===================================================== */

    ctx.fillStyle = amber;

    ctx.beginPath();

    ctx.roundRect(centerX - 36, currentTop, 72, 5, 3);

    ctx.fill();

    currentTop += 5 + 24;

    /* =====================================================
       HEADLINE
    ===================================================== */

    const headlineItem = drawCenteredText({
      text: "We'd love your feedback",
      font: "600 30px Arial",
      fillStyle: darkText,
      top: currentTop,
    });

    currentTop = headlineItem.bottom + 27;

    /* =====================================================
       QR PANEL
    ===================================================== */

    const qrSize = 455;

    const qrX = centerX - qrSize / 2;

    const qrY = currentTop;

    const qrPadding = 25;

    /*
     * QR shadow
     */

    ctx.save();

    ctx.shadowColor = "rgba(70, 50, 30, 0.12)";

    ctx.shadowBlur = 22;

    ctx.shadowOffsetY = 7;

    ctx.fillStyle = "#FFFFFF";

    ctx.beginPath();

    ctx.roundRect(
      qrX - qrPadding,
      qrY - qrPadding,
      qrSize + qrPadding * 2,
      qrSize + qrPadding * 2,
      24,
    );

    ctx.fill();

    ctx.restore();

    /* =====================================================
       QR CODE
    ===================================================== */

    const qrCenterX = qrX + qrSize / 2;

    const qrCenterY = qrY + qrSize / 2;

    drawStyledQRCode({
      ctx,
      value: storefrontUrl,
      x: qrX,
      y: qrY,
      size: qrSize,
      color: qrColor,
      background: "#FFFFFF",
      centerLogo: {
        x: qrCenterX,
        y: qrCenterY,
        radius: 45,
      },
    });

    /* =====================================================
       GOOGLE G CENTER BADGE
    ===================================================== */

    ctx.fillStyle = "#FFFFFF";

    ctx.beginPath();

    ctx.arc(qrCenterX, qrCenterY, 47, 0, Math.PI * 2);

    ctx.fill();

    ctx.save();

    ctx.font = "900 45px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "middle";

    ctx.fillStyle = googleBlue;

    ctx.fillText("G", qrCenterX, qrCenterY);

    ctx.strokeStyle = googleRed;

    ctx.lineWidth = 5;

    ctx.beginPath();

    ctx.arc(qrCenterX, qrCenterY, 22, -0.65, 0.15);

    ctx.stroke();

    ctx.strokeStyle = googleYellow;

    ctx.beginPath();

    ctx.arc(qrCenterX, qrCenterY, 22, 0.15, 0.95);

    ctx.stroke();

    ctx.strokeStyle = googleGreen;

    ctx.beginPath();

    ctx.arc(qrCenterX, qrCenterY, 22, 0.95, 1.65);

    ctx.stroke();

    ctx.restore();

    /*
     * Reduced space below QR panel.
     */
    currentTop = qrY + qrSize + qrPadding + 28;

    /* =====================================================
       STARS
    ===================================================== */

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

    const starOuter = 28;
    const starInner = 13;
    const starSpacing = 82;

    const starY = currentTop + starOuter;

    ctx.fillStyle = amber;

    for (let i = 0; i < 5; i++) {
      const offset = (i - 2) * starSpacing;

      star(centerX + offset, starY, starOuter, starInner);
    }

    currentTop = starY + starOuter + 21;

    /* =====================================================
       MAIN CTA
    ===================================================== */

    const enjoyedItem = drawCenteredText({
      text: "Enjoyed your visit?",
      font: "700 34px Arial",
      fillStyle: darkText,
      top: currentTop,
    });

    currentTop = enjoyedItem.bottom + 7;

    /* =====================================================
       SUPPORTING CTA
    ===================================================== */

    const feedbackItem = drawCenteredText({
      text: "Let us know how we did!",
      font: "400 27px Arial",
      fillStyle: mutedText,
      top: currentTop,
    });

    currentTop = feedbackItem.bottom + 20;

    /* =====================================================
       SCAN INSTRUCTION
    ===================================================== */

    const scanItem = drawCenteredText({
      text: "Scan to review on Google",
      font: "700 28px Arial",
      fillStyle: primaryColor === "#0788C9" ? amber : primaryColor,
      top: currentTop,
    });

    currentTop = scanItem.bottom + 8;

    /* =====================================================
       GOOGLE WORDMARK
    ===================================================== */

    const googleFontSize = 64;

    const googleFont = `700 ${googleFontSize}px Arial`;

    const googleLetters = [
      {
        char: "G",
        color: googleBlue,
      },
      {
        char: "o",
        color: googleRed,
      },
      {
        char: "o",
        color: googleYellow,
      },
      {
        char: "g",
        color: googleBlue,
      },
      {
        char: "l",
        color: googleGreen,
      },
      {
        char: "e",
        color: googleRed,
      },
    ];

    ctx.font = googleFont;

    const googleWidths = googleLetters.map(
      ({ char }) => ctx.measureText(char).width,
    );

    const googleSpacing = 1;

    const totalGoogleWidth =
      googleWidths.reduce((sum, width) => sum + width, 0) +
      googleSpacing * (googleLetters.length - 1);

    const googleMetrics = getTextMetrics("Google", googleFont);

    let googleX = centerX - totalGoogleWidth / 2;

    ctx.textAlign = "left";

    ctx.textBaseline = "alphabetic";

    googleLetters.forEach(({ char, color }, index) => {
      ctx.font = googleFont;

      ctx.fillStyle = color;

      ctx.fillText(char, googleX, currentTop + googleMetrics.ascent);

      googleX += googleWidths[index] + googleSpacing;
    });

    currentTop += googleMetrics.height;

    /*
     * IMPORTANT:
     * No bottom accent line.
     *
     * The card itself now ends naturally after the
     * Google logo with a much smaller bottom margin.
     */

    return canvas.toDataURL("image/png");
  }

  /* =======================================================
     NORMAL MENU POSTER
  ======================================================= */

  ctx.fillStyle = backgroundColor;

  ctx.fillRect(0, 0, W, H);

  /* =====================================================
     BACKGROUND GRID
  ===================================================== */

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

  /* =====================================================
     BOTTOM SECTION
  ===================================================== */

  ctx.fillStyle = primaryColor;

  ctx.fillRect(0, 700, W, H - 700);

  /* =====================================================
     HEADER
  ===================================================== */

  ctx.textAlign = "center";

  ctx.textBaseline = "top";

  ctx.fillStyle = primaryColor;

  ctx.font = "bold italic 96px Georgia";

  ctx.fillText("Scan Here", W / 2, 55);

  ctx.font = "italic 64px Georgia";

  /* =====================================================
     MENU QR
  ===================================================== */

  const menuQrSize = 760;
  const menuQrX = (W - menuQrSize) / 2;
  const menuQrY = 170;

  const framePadding = 20;

  const frameX = menuQrX - framePadding;

  const frameY = menuQrY - framePadding;

  const frameSize = menuQrSize + framePadding * 2;

  ctx.fillStyle = backgroundColor;

  ctx.beginPath();

  ctx.roundRect(frameX, frameY, frameSize, frameSize, 18);

  ctx.fill();

  /* =====================================================
     QR CORNERS
  ===================================================== */

  const cornerSize = 55;
  const cornerLineWidth = 10;

  const drawCorner = (x, y, horizontalDirection, verticalDirection) => {
    ctx.strokeStyle = secondaryColor;

    ctx.lineWidth = cornerLineWidth;

    ctx.lineCap = "round";

    ctx.lineJoin = "round";

    ctx.beginPath();

    ctx.moveTo(x, y);

    ctx.lineTo(x + cornerSize * horizontalDirection, y);

    ctx.moveTo(x, y);

    ctx.lineTo(x, y + cornerSize * verticalDirection);

    ctx.stroke();
  };

  drawCorner(frameX + 5, frameY + 5, 1, 1);

  drawCorner(frameX + frameSize - 5, frameY + 5, -1, 1);

  drawCorner(frameX + 5, frameY + frameSize - 5, 1, -1);

  drawCorner(frameX + frameSize - 5, frameY + frameSize - 5, -1, -1);

  /* =====================================================
     CENTER LOGO
  ===================================================== */

  const centerX = W / 2;

  const centerY = menuQrY + menuQrSize / 2;

  const logoSize = 130;
  const logoRadius = logoSize / 2;

  const logoGap = 14;

  const estimatedCellSize = menuQrSize / (41 + 8);

  const dotSafety = estimatedCellSize * 0.5;

  const centerExclusionRadius = logoRadius + logoGap + dotSafety;

  drawStyledQRCode({
    ctx,
    value: storefrontUrl,
    x: menuQrX,
    y: menuQrY,
    size: menuQrSize,
    color: primaryColor,
    background: "#FFFFFF",
    centerLogo: {
      x: centerX,
      y: centerY,
      radius: centerExclusionRadius,
    },
  });

  /* =====================================================
     LOGO BUFFER
  ===================================================== */

  const whiteBufferRadius = logoRadius + logoGap;

  ctx.fillStyle = "#FFFFFF";

  ctx.beginPath();

  ctx.arc(centerX, centerY, whiteBufferRadius, 0, Math.PI * 2);

  ctx.fill();

  /* =====================================================
     LOGO CIRCLE
  ===================================================== */

  ctx.fillStyle = primaryColor;

  ctx.beginPath();

  ctx.arc(centerX, centerY, logoRadius, 0, Math.PI * 2);

  ctx.fill();

  /* =====================================================
     TENANT LOGO
  ===================================================== */

  let logoLoaded = false;

  if (tenant?.logo) {
    try {
      const logoImage = new Image();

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

  /* =====================================================
     FALLBACK LOGO
  ===================================================== */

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

  /* =====================================================
     SLUG
  ===================================================== */

  // SLUG
  const slug = tenant?.slug;

  if (slug) {
    ctx.fillStyle = backgroundColor;
    ctx.font = "bold 38px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`/${slug}`, W / 2, 990);
  }

  // STORE NAME
  const storeName = tenant?.name;

  if (storeName) {
    ctx.fillStyle = backgroundColor;
    ctx.font = "bold 32px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(storeName, W / 2, 1035);
  }

  /* =====================================================
     MENU FOOTER
  ===================================================== */

  ctx.fillStyle = backgroundColor;

  ctx.textAlign = "center";

  ctx.textBaseline = "top";

  ctx.font = "bold 28px Arial";

  // Footer tagline
  ctx.font = "20px Arial";

  ctx.fillText("Fresh • Delicious • Made with ❤️", W / 2, 1080);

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

  /* =======================================================
     GENERATE POSTER
  ======================================================= */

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

  /* =======================================================
     COPY TO CLIPBOARD
  ======================================================= */

  const handleCopyToClipboard = useCallback(() => {
    if (!storefrontUrl) return;

    navigator.clipboard.writeText(storefrontUrl).then(() => {
      // Optional: could add visual feedback
    });
  }, [storefrontUrl]);

  /* =======================================================
     DOWNLOAD
  ======================================================= */

  const handleDownload = () => {
    if (!posterUrl) return;

    const link = document.createElement("a");

    const safeName = tenant?.name
      ? tenant.name.replace(/[^a-z0-9]/gi, "-").toLowerCase()
      : "menu";

    link.download = `${safeName}-${
      purpose === "review" ? "google-review" : "menu"
    }-qr.png`;

    link.href = posterUrl;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);
  };

  /* =======================================================
     SHARE
  ======================================================= */

  const handleShare = useCallback(async () => {
    if (!storefrontUrl) return;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${tenant?.name || "Our Store"} - Menu`,
          text: `Explore ${tenant?.name || "our store"} online`,
          url: storefrontUrl,
        });
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Sharing failed:", error);
          window.open(storefrontUrl, "_blank", "noopener,noreferrer");
        }
      }
    } else {
      window.open(storefrontUrl, "_blank", "noopener,noreferrer");
    }
  }, [storefrontUrl, tenant]);

  /* =======================================================
     UI
  ======================================================= */

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        {loading ? (
          <div className="flex aspect-square w-full max-w-[400px] items-center justify-center rounded-xl border bg-muted">
            <p className="text-sm text-muted-foreground">
              Generating QR poster...
            </p>
          </div>
        ) : posterUrl ? (
          <div className="w-full max-w-[400px] overflow-hidden rounded-xl border bg-white shadow-sm">
            {/* QR Code - clickable to share */}
            <button
              type="button"
              onClick={handleShare}
              className="block w-full cursor-pointer rounded-full hover:opacity-90 transition-opacity"
              title="Share QR on social media"
            >
              <img
                src={posterUrl}
                alt={`QR ${
                  purpose === "review" ? "for Google reviews" : "menu"
                } for ${tenant?.name || "store"}`}
                className="block h-auto w-full"
              />
            </button>
          </div>
        ) : (
          <div className="flex aspect-square w-full max-w-[400px] items-center justify-center rounded-xl border bg-muted">
            <p className="text-sm text-muted-foreground">
              QR preview unavailable
            </p>
          </div>
        )}
      </div>

      {/* Icon-only horizontal action buttons: Download, Share, Close */}
      <div className="flex gap-2">
        {/* Download button - icon only, square, full width */}
        <Button
          type="button"
          onClick={handleDownload}
          disabled={!posterUrl || loading}
          className="flex-1 rounded-full bg-secondary text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-5 w-5" />
        </Button>

        {/* Share button - icon only, square, full width */}
        <Button
          type="button"
          onClick={handleShare}
          disabled={!storefrontUrl}
          className="flex-1 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Share className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
