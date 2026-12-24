import assert from "node:assert/strict";
import test from "node:test";
import "../../../integration/resolve-aliases.mjs";

const { PdfDocument, pdfSafe, textWidth, wrapText } = await import("../../../../lib/printing/pdf-writer.js");
const { buildInvoicePdf } = await import("../../../../lib/printing/invoice-pdf.js");
const { invoicePdfFilename } = await import("../../../../lib/printing/invoice-pdf-response.js");
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

const asText = (bytes) => Buffer.from(bytes).toString("latin1");

/* All the text of a PDF as pdf.js reads it (through the embedded font's ToUnicode map). */
async function textOf(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  let out = "";

  for (let p = 1; p <= doc.numPages; p += 1) {
    const content = await (await doc.getPage(p)).getTextContent();

    out += `${content.items.map((it) => it.str).join("\n")}\n`;
  }

  return { text: out, pages: doc.numPages };
}

const RUPEE = "₹";

test("pdfSafe keeps what the embedded font can draw and replaces the rest", () => {
  assert.equal(pdfSafe("Cake (1 kg)"), "Cake (1 kg)");
  assert.equal(pdfSafe(`${RUPEE}100 café`), `${RUPEE}100 café`);
  assert.match(pdfSafe("नमस्ते"), /^\?+$/);
  assert.equal(pdfSafe("a\nb"), "a b");
});

test("textWidth grows with size and bold", () => {
  assert.ok(textWidth("Invoice", 10) > 0);
  assert.ok(textWidth("Invoice", 20) > textWidth("Invoice", 10));
  assert.ok(textWidth("Invoice", 10, true) >= textWidth("Invoice", 10));
});

test("wrapText keeps every line within the width", () => {
  const lines = wrapText("alpha beta gamma delta epsilon zeta eta theta", 30, 9);

  assert.ok(lines.length > 1);
  for (const line of lines) assert.ok(textWidth(line, 9) <= 30.01, line);
});

test("a document is a well-formed PDF with correct xref offsets", () => {
  const pdf = new PdfDocument({ title: "Test" });

  pdf.addPage();
  pdf.text(10, 10, "Hello");
  pdf.text(10, 20, "Bold", { bold: true });
  pdf.line(10, 12, 100, 12);
  pdf.rect(10, 15, 50, 10, { fill: 0.9 });

  const bytes = pdf.toBytes();
  const text = asText(bytes);

  assert.ok(text.startsWith("%PDF-1."));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.equal(pdf.pageCount, 1);

  const xrefAt = Number(/startxref\s+(\d+)/.exec(text)[1]);

  assert.ok(text.slice(xrefAt).startsWith("xref"));

  const entries = [...text.slice(xrefAt).matchAll(/(\d{10}) \d{5} n/g)].map((m) => Number(m[1]));

  assert.ok(entries.length > 3);
  entries.forEach((offset, i) => {
    assert.ok(text.slice(offset).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset`);
  });
});

const sample = {
  docType: "tax_invoice",
  number: "INV/26-27/0001",
  status: "issued",
  issuedAt: "2026-12-23T10:00:00Z",
  customer: { name: "Asha" },
  items: [{ name: "Cake", qty: 1, unitPrice: 590, gstRate: 18, hsnSac: "1905" }],
  subtotal: 590,
  total: 590,
  taxableValue: 500,
  cgst: 45,
  sgst: 45,
  igst: 0,
  taxBreakup: [{ rate: 18, hsnSac: "1905", taxable: 500, tax: 90 }],
  seller: { name: "Acme Bakers", gstin: "27AAPFU0939F1ZV", address: "Pune" },
};

test("invoice PDF holds the number, seller GSTIN, rupee sign and one page for a small bill", async () => {
  const { text, pages } = await textOf(buildInvoicePdf({ invoice: sample, tenant: { name: "Acme Bakers" } }));

  assert.ok(text.includes("INV/26-27/0001"));
  assert.ok(text.includes("27AAPFU0939F1ZV"));
  assert.ok(text.includes(`${RUPEE}590.00`));
  assert.equal(pages, 1);
});

test("accented Latin names print and other scripts become ?", async () => {
  const invoice = { ...sample, customer: { name: "José नम" } };
  const { text } = await textOf(buildInvoicePdf({ invoice, tenant: {} }));

  assert.ok(text.includes("José ??"));
});

test("a long bill paginates", async () => {
  const items = Array.from({ length: 60 }, (_, i) => ({ name: `Item ${i}`, qty: 1, unitPrice: 10 }));
  const { pages } = await textOf(buildInvoicePdf({ invoice: { ...sample, items }, tenant: {} }));

  assert.ok(pages >= 2);
});

test("the file stays small because only a font subset is embedded", () => {
  assert.ok(buildInvoicePdf({ invoice: sample, tenant: {} }).byteLength < 150_000);
});

test("a credit note names the invoice it reverses", async () => {
  const { text } = await textOf(
    buildInvoicePdf({
      invoice: { ...sample, docType: "credit_note", number: "CN/26-27/0001", refInvoiceNumber: "INV/26-27/0001", reason: "Returned" },
      tenant: {},
    }),
  );

  assert.ok(text.includes("CN/26-27/0001"));
  assert.ok(/AGAINST INVOICE/i.test(text));
});

test("download file names have no slashes", () => {
  assert.equal(invoicePdfFilename({ number: "INV/26-27/0001" }), "INV-26-27-0001.pdf");
  assert.equal(invoicePdfFilename({ id: "abc" }), "abc.pdf");
  assert.equal(invoicePdfFilename({}), "invoice.pdf");
});

const { jpegInfo, pdfImageUrl } = await import("../../../../lib/printing/pdf-image.js");
const { normalizeTaxSettings, sellerSnapshot } = await import("../../../../lib/orders/gst/tax-settings.js");

/* Just the markers a reader needs: SOI, a frame header of 32 x 16 with 3 components. */
const tinyJpeg = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x20, 0x03,
  1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9,
]);

test("jpegInfo reads the size and rejects anything else", () => {
  assert.deepEqual(jpegInfo(tinyJpeg), { width: 32, height: 16, components: 3 });
  assert.equal(jpegInfo(Uint8Array.from([1, 2, 3, 4])), null);
  assert.equal(jpegInfo(null), null);
});

test("only Cloudinary delivery URLs are fetched, as a white-background JPEG", () => {
  const url = "https://res.cloudinary.com/demo/image/upload/v1/indocia/test/s1/settings/stamp/a.png";

  assert.ok(pdfImageUrl(url).includes("/upload/f_jpg,b_white,w_500,q_85/v1/"));
  assert.equal(pdfImageUrl("https://evil.example/upload/a.png"), null);
  assert.equal(pdfImageUrl("http://res.cloudinary.com/demo/image/upload/a.png"), null);
  assert.equal(pdfImageUrl("not a url"), null);
});

test("signature and stamp addresses are kept only when https, and reach the seller snapshot", () => {
  const ok = normalizeTaxSettings({ signatureUrl: "https://res.cloudinary.com/x/upload/a.png", stampUrl: "javascript:alert(1)" });

  assert.equal(ok.signatureUrl, "https://res.cloudinary.com/x/upload/a.png");
  assert.equal(ok.stampUrl, "");
  assert.equal(sellerSnapshot({ name: "T" }, ok).signatureUrl, ok.signatureUrl);
});

test("images are embedded in the PDF as JPEG streams", () => {
  const image = { jpeg: tinyJpeg, width: 32, height: 16, components: 3 };
  const bytes = buildInvoicePdf({
    invoice: { ...sample, seller: { ...sample.seller, signatoryName: "R Kumar" } },
    tenant: {},
    images: { signature: image, stamp: image },
  });
  const text = asText(bytes);

  assert.ok(text.includes("/DCTDecode"));
  assert.equal((text.match(/\/Subtype \/Image/g) || []).length, 1);
  assert.ok(text.includes("/Im1 Do"));
});

const { upiPayUri, qrRows } = await import("../../../../lib/printing/upi-qr.js");

test("UPI links carry the id, name and amount", () => {
  assert.equal(upiPayUri({ upiId: "" }), "");

  const link = upiPayUri({ upiId: "shop@okbank", name: "Acme Bakers", amount: 249.9, note: "INV/26-27/0001" });

  assert.ok(link.startsWith("upi://pay?pa=shop%40okbank"));
  assert.ok(link.includes("am=249.90"));
  assert.ok(link.includes("cu=INR"));
});

test("a QR is a square of modules", () => {
  const rows = qrRows("upi://pay?pa=shop@okbank&am=10.00");

  assert.ok(rows.length >= 21);
  assert.ok(rows.every((row) => row.length === rows.length));
  assert.equal(qrRows(""), null);
});

const designed = {
  ...sample,
  payment: { status: "on_account", due: 590, paid: 0, overdue: true, daysOverdue: 3, dueDate: "2026-12-22" },
  seller: {
    ...sample.seller,
    accentColor: "#1d4ed8",
    upiId: "acme@okbank",
    showUpiQr: true,
    tradeName: "Acme",
    bank: { accountName: "Acme Bakers", accountNumber: "123456789012", ifsc: "HDFC0001234", bankName: "HDFC Bank" },
  },
};

test("the PDF shows the balance due, bank details and a UPI QR, in the accent colour", async () => {
  const bytes = buildInvoicePdf({ invoice: designed, tenant: {} });
  const { text, pages } = await textOf(bytes);

  assert.ok(text.includes("Balance due: ₹590.00"));
  assert.ok(text.includes("3 days overdue"));
  assert.ok(text.includes("HDFC0001234"));
  assert.ok(text.includes("SCAN TO PAY"));
  assert.ok(asText(bytes).includes(" rg"));
  assert.equal(pages, 1);
});

test("nothing to pay: no balance line and no QR, but the bank details stay", async () => {
  const paid = { ...designed, payment: { status: "paid", due: 0, paid: 590, overdue: false, daysOverdue: 0 } };
  const { text } = await textOf(buildInvoicePdf({ invoice: paid, tenant: {} }));

  assert.ok(!text.includes("Balance due"));
  assert.ok(!text.includes("SCAN TO PAY"));
  assert.ok(text.includes("123456789012"));
});

test("a PDF without design settings is unchanged: black and white", () => {
  const bytes = buildInvoicePdf({ invoice: sample, tenant: {} });

  assert.ok(!asText(bytes).includes(" rg"));
});
