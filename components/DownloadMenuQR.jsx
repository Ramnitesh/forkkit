"use client";

import { useEffect, useState } from "react";

import QRCode from "qrcode";

import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

const generateMenuPoster = async ({ storefrontUrl, tenant }) => {
  const canvas = document.createElement("canvas");

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas is not supported");
  }

  // ---------------------------------------------------------
  // Canvas
  // ---------------------------------------------------------

  const W = 1080;
  const H = 1080;

  canvas.width = W;
  canvas.height = H;

  // ---------------------------------------------------------
  // Theme colors
  // ---------------------------------------------------------

  const primaryColor = tenant?.primaryColor || "#155B68";

  const secondaryColor = tenant?.accentColor || "#C99A5B";

  const backgroundColor = tenant?.backgroundColor || secondaryColor;

  // ---------------------------------------------------------
  // Background
  // ---------------------------------------------------------

  ctx.fillStyle = backgroundColor;

  ctx.fillRect(0, 0, W, H);

  // ---------------------------------------------------------
  // Grid
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // Bottom section
  // ---------------------------------------------------------

  ctx.fillStyle = primaryColor;

  ctx.fillRect(0, 700, W, H - 700);

  // ---------------------------------------------------------
  // Header
  // ---------------------------------------------------------

  ctx.textAlign = "center";

  ctx.textBaseline = "top";

  ctx.fillStyle = primaryColor;

  ctx.font = "bold italic 110px Georgia";

  ctx.fillText("Scan Here", W / 2, 40);

  ctx.font = "italic 76px Georgia";

  ctx.fillText("for the Menu", W / 2, 160);

  // ---------------------------------------------------------
  // Sparkle
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // QR Code
  // ---------------------------------------------------------

  const qrSize = 640;

  const qrX = (W - qrSize) / 2;

  const qrY = 250;

  const qrDataUrl = await QRCode.toDataURL(storefrontUrl, {
    width: qrSize,

    margin: 2,

    errorCorrectionLevel: "H",

    color: {
      // QR CODE = WHITE
      dark: primaryColor,

      // QR background
      light: backgroundColor,
    },
  });

  const qrImage = new Image();

  await new Promise((resolve, reject) => {
    qrImage.onload = resolve;

    qrImage.onerror = reject;

    qrImage.src = qrDataUrl;
  });

  // ---------------------------------------------------------
  // QR Frame + L Shape Corners
  // ---------------------------------------------------------

  const framePadding = 20;

  const cornerSize = 55;

  const cornerLineWidth = 10;

  const frameX = qrX - framePadding;

  const frameY = qrY - framePadding;

  const frameSize = qrSize + framePadding * 2;

  // ---------------------------------------------------------
  // QR Background Frame
  // ---------------------------------------------------------

  ctx.fillStyle = backgroundColor;

  ctx.beginPath();

  ctx.roundRect(frameX, frameY, frameSize, frameSize, 18);

  ctx.fill();

  // ---------------------------------------------------------
  // L Shape Corner Helper
  // ---------------------------------------------------------

  const drawCorner = (x, y, horizontalDirection, verticalDirection) => {
    ctx.strokeStyle = secondaryColor;

    ctx.lineWidth = cornerLineWidth;

    ctx.lineCap = "round";

    ctx.lineJoin = "round";

    ctx.beginPath();

    // Horizontal line
    ctx.moveTo(x, y);

    ctx.lineTo(x + cornerSize * horizontalDirection, y);

    // Vertical line
    ctx.moveTo(x, y);

    ctx.lineTo(x, y + cornerSize * verticalDirection);

    ctx.stroke();
  };

  // ---------------------------------------------------------
  // Top Left
  // ---------------------------------------------------------

  drawCorner(frameX + 5, frameY + 5, 1, 1);

  // ---------------------------------------------------------
  // Top Right
  // ---------------------------------------------------------

  drawCorner(frameX + frameSize - 5, frameY + 5, -1, 1);

  // ---------------------------------------------------------
  // Bottom Left
  // ---------------------------------------------------------

  drawCorner(frameX + 5, frameY + frameSize - 5, 1, -1);

  // ---------------------------------------------------------
  // Bottom Right
  // ---------------------------------------------------------

  drawCorner(frameX + frameSize - 5, frameY + frameSize - 5, -1, -1);

  // ---------------------------------------------------------
  // Draw QR
  // ---------------------------------------------------------

  ctx.drawImage(qrImage, qrX, qrY, qrSize, qrSize);

  // ---------------------------------------------------------
  // Center Logo
  // ---------------------------------------------------------

  const centerX = W / 2;

  const centerY = qrY + qrSize / 2;

  const logoSize = 130;

  // ---------------------------------------------------------
  // Logo Background
  // ---------------------------------------------------------

  ctx.fillStyle = primaryColor;

  ctx.beginPath();

  ctx.roundRect(
    centerX - logoSize / 2,
    centerY - logoSize / 2,
    logoSize,
    logoSize,
    16,
  );

  ctx.fill();

  // ---------------------------------------------------------
  // Tenant Logo / Name
  // ---------------------------------------------------------

  let logoLoaded = false;

  if (tenant?.logo) {
    try {
      const logoImage = new Image();

      // IMPORTANT:
      // Must be set BEFORE src
      logoImage.crossOrigin = "anonymous";

      await new Promise((resolve, reject) => {
        logoImage.onload = resolve;

        logoImage.onerror = reject;

        logoImage.src = tenant.logo;
      });

      // -----------------------------------------------------
      // Fit Logo Inside Box
      // -----------------------------------------------------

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

      ctx.drawImage(logoImage, logoX, logoY, drawWidth, drawHeight);

      logoLoaded = true;
    } catch (error) {
      console.warn(
        "Tenant logo could not be loaded. Using tenant name instead.",
        error,
      );

      logoLoaded = false;
    }
  }

  // ---------------------------------------------------------
  // Fallback: Tenant Name
  // ---------------------------------------------------------

  if (!logoLoaded) {
    const tenantName = tenant?.name || "MENU";

    ctx.fillStyle = backgroundColor;

    ctx.textAlign = "center";

    ctx.textBaseline = "middle";

    const maxTextWidth = logoSize - 20;

    let fontSize = 24;

    // Automatically reduce font size
    // until the name fits
    while (fontSize > 10) {
      ctx.font = `bold ${fontSize}px Arial`;

      if (ctx.measureText(tenantName).width <= maxTextWidth) {
        break;
      }

      fontSize--;
    }

    // Tenant name
    ctx.fillText(tenantName, centerX, centerY - 10);

    // ONLINE
    ctx.font = "bold 10px Arial";

    ctx.fillText("ONLINE", centerX, centerY + 20);
  }

  // ---------------------------------------------------------
  // Storefront Slug
  // ---------------------------------------------------------

  const slug = tenant?.slug;

  if (slug) {
    ctx.fillStyle = primaryColor;

    ctx.font = "bold 38px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "top";

    ctx.fillText(`/${slug}`, W / 2, 910);
  }

  // ---------------------------------------------------------
  // Storefront Name
  // ---------------------------------------------------------

  const storeName = tenant?.name;

  if (storeName) {
    ctx.fillStyle = primaryColor;

    ctx.font = "bold 32px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "top";

    ctx.fillText(storeName, W / 2, 955);
  }

  // ---------------------------------------------------------
  // Footer
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // Return PNG
  // ---------------------------------------------------------

  return canvas.toDataURL("image/png");
};

// =========================================================
// Component
// =========================================================

export default function DownloadMenuQR({ storefrontUrl, tenant }) {
  const [posterUrl, setPosterUrl] = useState("");

  const [loading, setLoading] = useState(false);

  // ---------------------------------------------------------
  // Generate Poster
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // Download
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // UI
  // ---------------------------------------------------------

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
