/*
 * UPI payment QR for an invoice: the upi://pay link and the QR matrix the PDF
 * and the invoice page draw. Works in the browser and on the server.
 */
import QRCode from "qrcode";

const clean = (value, max) => String(value ?? "").replace(/[^\w .@&/,-]/g, "").trim().slice(0, max);

/** upi://pay?... for an amount, or "" when there is no UPI id. */
export function upiPayUri({ upiId, name = "", amount = 0, note = "" }) {
  const address = String(upiId || "").trim();

  if (!address) return "";

  const params = [`pa=${encodeURIComponent(address)}`];

  if (clean(name, 40)) params.push(`pn=${encodeURIComponent(clean(name, 40))}`);
  if (Number(amount) > 0) params.push(`am=${(Math.round(Number(amount) * 100) / 100).toFixed(2)}`);
  params.push("cu=INR");
  if (clean(note, 40)) params.push(`tn=${encodeURIComponent(clean(note, 40))}`);

  return `upi://pay?${params.join("&")}`;
}

/** The QR as rows of booleans (true = dark module), or null for empty text. */
export function qrRows(text) {
  if (!text) return null;

  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const rows = [];

  for (let r = 0; r < modules.size; r += 1) {
    const row = [];

    for (let c = 0; c < modules.size; c += 1) row.push(Boolean(modules.get(r, c)));
    rows.push(row);
  }

  return rows;
}
