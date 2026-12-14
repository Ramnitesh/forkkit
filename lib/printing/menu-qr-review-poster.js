/* The "review us on Google" poster. */

import { drawStyledQRCode } from "./menu-qr-code.js";

export const drawReviewPoster = ({ canvas, ctx, storefrontUrl, tenant, primaryColor }) => {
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
};
