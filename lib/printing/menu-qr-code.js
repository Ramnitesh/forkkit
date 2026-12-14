/* The dotted QR code with rounded finder patterns, drawn on a canvas. */

import QRCode from "qrcode";

export const drawStyledQRCode = ({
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
