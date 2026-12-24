import assert from "node:assert/strict";
import test from "node:test";
import { inflateRawSync } from "node:zlib";
import "../../../integration/resolve-aliases.mjs";

const { buildZip } = await import("../../../../lib/printing/zip-writer.js");
const { buildAccountantPack, PDF_LIMIT } = await import("../../../../lib/orders/accountant-pack.js");

/* Read a ZIP back the way an unzip tool does: central directory, then each entry. */
function readZip(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const files = new Map();

  for (let i = 0; i < count; i += 1) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50);

    const csize = zip.readUInt32LE(at + 20);
    const usize = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = inflateRawSync(zip.subarray(start, start + csize));

    assert.equal(data.length, usize);
    files.set(name, data);
    at += 46 + nameLength;
  }

  return files;
}

test("a ZIP holds every file with its name and bytes intact", () => {
  const zip = buildZip([
    { name: "a.txt", data: "hello ₹" },
    { name: "invoices/b.bin", data: Buffer.from([0, 1, 2, 255]) },
  ]);
  const files = readZip(zip);

  assert.deepEqual([...files.keys()], ["a.txt", "invoices/b.bin"]);
  assert.equal(files.get("a.txt").toString("utf8"), "hello ₹");
  assert.deepEqual([...files.get("invoices/b.bin")], [0, 1, 2, 255]);
});

const invoice = (over = {}) => ({
  id: "i1",
  tenantId: "t1",
  number: "HR/26-27/0001",
  status: "issued",
  docType: "tax_invoice",
  issuedAt: "2026-12-10T05:00:00.000Z",
  placeOfSupply: "06",
  customer: { name: "Asha" },
  buyer: {},
  items: [{ name: "Naan", qty: 10, unitPrice: 105, hsnSac: "1905", gstRate: 5 }],
  subtotal: 1050,
  total: 1050,
  taxableValue: 1000,
  cgst: 25,
  sgst: 25,
  igst: 0,
  taxBreakup: [{ rate: 5, hsnSac: "1905", taxable: 1000, cgst: 25, sgst: 25, igst: 0, tax: 50 }],
  seller: { name: "Hayat", gstin: "06ABCDE1234F1Z4" },
  ...over,
});

const tenant = { name: "Hayat", taxSettings: { gstRegistered: true, gstin: "06ABCDE1234F1Z4", stateCode: "06", legalName: "Hayat" } };

test("the accountant's pack has the register, summaries, GSTR-1 file and one PDF per document", async () => {
  const zip = await buildAccountantPack({ invoices: [invoice(), invoice({ id: "i2", number: "HR/26-27/0002" })], tenant, month: "2026-12" });
  const files = readZip(zip);

  assert.deepEqual(
    [...files.keys()].sort(),
    ["README.txt", "gst-rate-summary.csv", "gstr1-122026.json", "invoices/HR-26-27-0001.pdf", "invoices/HR-26-27-0002.pdf", "sales-register.csv"],
  );
  assert.ok(files.get("invoices/HR-26-27-0001.pdf").subarray(0, 5).toString() === "%PDF-");
  assert.equal(JSON.parse(files.get("gstr1-122026.json")).fp, "122026");
  assert.ok(files.get("README.txt").toString().includes("Documents issued: 2"));
  assert.ok(files.get("sales-register.csv").toString().includes("HR/26-27/0002"));
});

test("a month with too many documents leaves the PDFs out and says so", async () => {
  const many = Array.from({ length: PDF_LIMIT + 1 }, (_, i) => invoice({ id: `i${i}`, number: `HR/26-27/${String(i + 1).padStart(4, "0")}` }));
  const files = readZip(await buildAccountantPack({ invoices: many, tenant, month: "2026-12" }));

  assert.ok(![...files.keys()].some((name) => name.startsWith("invoices/")));
  assert.ok(files.get("README.txt").toString().includes("PDFs are left out"));
});
