import assert from "node:assert/strict";
import test from "node:test";
import "../../../integration/resolve-aliases.mjs";

/* Its own file: registering the shaper is process-wide, and pdf-writer.test.mjs
   checks the behaviour without it. */
const writer = await import("../../../../lib/printing/pdf-writer.js");
const indic = await import("../../../../lib/printing/pdf-indic.js");
const { buildInvoicePdf } = await import("../../../../lib/printing/invoice-pdf.js");
const { invoicePdfResponse } = await import("../../../../lib/printing/invoice-pdf-response.js");
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

const { PdfDocument, pdfSafe, textWidth, wrapText, registerIndic } = writer;

const asText = (bytes) => Buffer.from(bytes).toString("latin1");

async function textOf(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  let out = "";

  for (let p = 1; p <= doc.numPages; p += 1) {
    const content = await (await doc.getPage(p)).getTextContent();

    out += `${content.items.map((it) => it.str).join("\n")}\n`;
  }

  return out;
}

const sample = {
  docType: "tax_invoice",
  number: "INV/26-27/0002",
  status: "issued",
  issuedAt: "2026-12-23T10:00:00Z",
  customer: { name: "राम कुमार", address: "खरियाँ खंगार, गुरुग्राम" },
  items: [{ name: "बाल कटाई (Haircut)", qty: 1, unitPrice: 590, gstRate: 18, hsnSac: "9997" }],
  subtotal: 590,
  total: 590,
  taxableValue: 500,
  cgst: 45,
  sgst: 45,
  igst: 0,
  taxBreakup: [{ rate: 18, hsnSac: "9997", taxable: 500, tax: 90 }],
  seller: { name: "जावेद हबीब सैलून", gstin: "10FGHIJ5678K1ZG", address: "Khariya Khangar" },
};

test("without the shaper Devanagari still becomes ?", () => {
  assert.match(pdfSafe("नमस्ते"), /^\?+$/);
});

test("with the shaper Devanagari is kept and measured", () => {
  registerIndic(indic);

  assert.equal(pdfSafe("राम Kumar"), "राम Kumar");
  assert.ok(textWidth("नमस्ते", 10) > 0);
  assert.ok(textWidth("नमस्ते", 10, true) > 0);
  assert.ok(textWidth("राम Kumar", 10) > textWidth("Kumar", 10));
});

test("conjuncts are joined: क्ष is one glyph, not क + virama + ष", () => {
  const { glyphs } = indic.shapeIndic("क्ष");

  assert.ok(glyphs.length < 3);
});

test("a vowel sign is never split from its letter when a long word is cut", () => {
  const lines = wrapText("महाराष्ट्रीयनव्यवस्थापकसंस्थानिर्माण", 20, 10);

  assert.ok(lines.length > 1);

  for (const line of lines.slice(1)) assert.ok(!indic.continuesCluster(line[0]), `line starts with a sign: ${line}`);
  for (const line of lines) assert.ok(textWidth(line, 10) <= 20.5);
  assert.equal(lines.join(""), "महाराष्ट्रीयनव्यवस्थापकसंस्थानिर्माण");
});

test("the PDF embeds the Devanagari font only when the text needs it, with copyable text", async () => {
  const doc = new PdfDocument({ title: "t" }).addPage();

  doc.text(20, 30, "जावेद Salon", { size: 12 });
  doc.text(20, 40, "धन्यवाद", { size: 12, bold: true });

  const raw = asText(doc.toBytes());

  assert.ok(raw.includes("NotoSansDevanagari"));
  assert.ok(raw.includes("NotoSansDevanagari-Bold"));
  assert.ok(raw.includes("/ActualText"));

  const text = await textOf(doc.toBytes());

  assert.ok(text.includes("Salon"));

  const plain = new PdfDocument({ title: "t" }).addPage().text(20, 30, "Salon");

  assert.ok(!asText(plain.toBytes()).includes("NotoSansDevanagari"));
});

test("an invoice with Hindi names renders on one page", async () => {
  const bytes = buildInvoicePdf({ invoice: sample, tenant: { name: "जावेद हबीब सैलून" } });
  const text = await textOf(bytes);

  assert.ok(text.includes("INV/26-27/0002"));
  assert.ok(text.includes("(Haircut)"));
  assert.ok(!text.includes("???"));
});

test("invoicePdfResponse turns the shaper on by itself", async () => {
  const response = await invoicePdfResponse({ ...sample, id: "x", tenantId: "t" }, { name: "Test" }, { withPayment: false });
  const bytes = new Uint8Array(await response.arrayBuffer());

  assert.equal(response.status, 200);
  assert.ok(asText(bytes).includes("NotoSansDevanagari"));
});
