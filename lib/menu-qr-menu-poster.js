/* The "scan here" menu poster. */

import { drawStyledQRCode } from "./menu-qr-code.js";

export const drawMenuPoster = async ({
  canvas,
  ctx,
  storefrontUrl,
  tenant,
  W,
  H,
  primaryColor,
  secondaryColor,
  backgroundColor,
}) => {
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
