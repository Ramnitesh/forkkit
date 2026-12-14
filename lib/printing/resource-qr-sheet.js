/* A printable page of QR cards, one for each table, room or seat. */

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);

export function qrSheetHtml(codes, businessName) {
  const cards = codes
    .map(
      (code) => `<div class="card">
  <div class="store">${escapeHtml(businessName)}</div>
  <img src="${escapeHtml(code.image)}" alt="">
  <div class="name">${escapeHtml(code.name)}</div>
  <div class="hint">Scan to order or book</div>
</div>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>QR codes</title><style>
  body { margin: 0; font-family: system-ui, sans-serif; color: #111; }
  .sheet { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8mm; padding: 8mm; }
  .card { break-inside: avoid; border: 1px dashed #999; border-radius: 4mm; padding: 6mm; text-align: center; }
  .card img { width: 62mm; height: 62mm; }
  .store { font-size: 12pt; font-weight: 600; }
  .name { font-size: 18pt; font-weight: 800; }
  .hint { font-size: 10pt; color: #555; }
</style></head><body><div class="sheet">
${cards}
</div></body></html>`;
}

/* False when the browser blocked the print window. */
export function printQrSheet(codes, businessName) {
  const page = window.open("", "_blank");
  if (!page) return false;

  page.document.write(qrSheetHtml(codes, businessName));
  page.document.close();
  page.onload = () => page.print();
  if (page.document.readyState === "complete") {
    page.onload = null;
    page.print();
  }
  return true;
}
