export const labelPreviewWidth = (format) => {
  const [width = 50] = String(format).match(/\d+/g)?.map(Number) || [];
  return Math.min(280, Math.max(150, width * 4));
};

export const labelPreviewHeight = (format) => {
  const [, height = 25] = String(format).match(/\d+/g)?.map(Number) || [];
  return Math.min(180, Math.max(80, height * 4));
};

export const labelDimensions = (format) => {
  const [width = 50, height = 25] =
    String(format).match(/\d+/g)?.map(Number) || [];
  return `${width} mm × ${height} mm`;
};

export const isCompactLabel = (format) => {
  const [, height = 25] = String(format).match(/\d+/g)?.map(Number) || [];
  return height <= 25;
};
