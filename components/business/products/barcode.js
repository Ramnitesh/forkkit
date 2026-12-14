export const eanCheckDigit = (value) => {
  const digits = String(value)
    .replace(/\D/g, "")
    .slice(0, 12)
    .padStart(12, "0");
  const sum = [...digits].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
    0,
  );
  return `${digits}${(10 - (sum % 10)) % 10}`;
};

/* EAN-13 needs a check digit. Crypto makes repeated clicks genuinely unique,
   while the time/counter fallback still works in older embedded browsers. */
export const createBarcode = () => {
  const entropy =
    typeof crypto !== "undefined" && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint32Array(1))[0]
      : Date.now() + Math.floor(Math.random() * 1000000);
  return eanCheckDigit(`890${String(entropy).padStart(9, "0").slice(-9)}`);
};

/* Old products may not have a stored barcode. Give them a stable, unique
   EAN preview/print value instead of printing the same fallback everywhere. */
export const barcodeFor = (product) => {
  if (product?.barcode) return eanCheckDigit(product.barcode);
  const seed = String(product?.id || product?.name || "product");
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return eanCheckDigit(`890${String(hash).padStart(9, "0").slice(-9)}`);
};

export const EAN_L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];

export const EAN_G = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];

export const EAN_R = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
];

export const EAN_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

export const eanBarcodeData = (value) => {
  const code = eanCheckDigit(value || "890000000000");
  const bits = `101${[...code.slice(1, 7)].map((digit, index) => (EAN_PARITY[Number(code[0])][index] === "L" ? EAN_L : EAN_G)[Number(digit)]).join("")}01010${[...code.slice(7)].map((digit) => EAN_R[Number(digit)]).join("")}101`;
  const guard = new Set([0, 1, 2, 45, 46, 47, 48, 49, 50, 92, 93, 94]);
  return { code, bits, guard };
};

export const eanBarcodeMarkup = (value) => {
  const { code, bits, guard } = eanBarcodeData(value);
  return `<svg viewBox="-10 0 115 48" role="img" aria-label="EAN-13 barcode ${code}" preserveAspectRatio="none" shape-rendering="crispEdges"><rect x="-10" width="115" height="48" fill="white"/>${[...bits].map((bit, index) => (bit === "1" ? `<rect x="${index}" y="0" width="1" height="${guard.has(index) ? 39 : 34}" fill="currentColor"/>` : "")).join("")}<text x="47.5" y="46" text-anchor="middle" font-size="7" letter-spacing="2" fill="currentColor">${code}</text></svg>`;
};
