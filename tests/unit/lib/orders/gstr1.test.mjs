import assert from "node:assert/strict";
import test from "node:test";

const { buildGstr1, monthBounds, summarizeGst } = await import("../../../../lib/orders/gst/gstr1.js");

const SELLER = { gstin: "06ABCDE1234F1Z4", stateCode: "06" };
const BUYER_GSTIN = "27AAPFU0939F1ZV";

const invoice = (over = {}) => ({
  id: "x",
  number: "HR/26-27/0001",
  status: "issued",
  docType: "tax_invoice",
  issuedAt: "2026-12-10T05:00:00.000Z",
  placeOfSupply: "06",
  buyer: {},
  total: 1050,
  taxableValue: 1000,
  cgst: 25,
  sgst: 25,
  igst: 0,
  taxBreakup: [{ rate: 5, hsnSac: "1905", taxable: 1000, cgst: 25, sgst: 25, igst: 0, tax: 50 }],
  items: [{ name: "Naan", qty: 10, hsnSac: "1905" }],
  ...over,
});

const b2bInvoice = (over = {}) =>
  invoice({
    number: "HR/26-27/0002",
    buyer: { gstin: BUYER_GSTIN },
    placeOfSupply: "27",
    cgst: 0,
    sgst: 0,
    igst: 50,
    taxBreakup: [{ rate: 5, hsnSac: "1905", taxable: 1000, cgst: 0, sgst: 0, igst: 50, tax: 50 }],
    ...over,
  });

test("a month is bounded in India time", () => {
  const bounds = monthBounds("2026-12");

  assert.equal(bounds.start, "2026-11-30T18:30:00.000Z");
  assert.equal(bounds.end, "2026-12-31T18:29:59.999Z");
  assert.equal(monthBounds("2026-13"), null);
  assert.equal(monthBounds("nope"), null);
});

test("B2B invoices are grouped by the buyer's GSTIN with the offline tool's field names", () => {
  const { json } = buildGstr1([b2bInvoice()], SELLER, "2026-12");

  assert.equal(json.gstin, SELLER.gstin);
  assert.equal(json.fp, "122026");
  assert.equal(json.b2b.length, 1);
  assert.equal(json.b2b[0].ctin, BUYER_GSTIN);

  const line = json.b2b[0].inv[0];

  assert.equal(line.inum, "HR/26-27/0002");
  assert.equal(line.idt, "10-12-2026");
  assert.equal(line.pos, "27");
  assert.equal(line.val, 1050);
  assert.deepEqual(line.itms[0].itm_det, { rt: 5, txval: 1000, iamt: 50, camt: 0, samt: 0, csamt: 0 });
});

test("small unregistered sales are added up by place of supply and rate", () => {
  const { json } = buildGstr1([invoice(), invoice({ number: "HR/26-27/0003" })], SELLER, "2026-12");

  assert.equal(json.b2b.length, 0);
  assert.equal(json.b2cs.length, 1);
  assert.deepEqual(json.b2cs[0], { sply_ty: "INTRA", rt: 5, typ: "OE", pos: "06", txval: 2000, iamt: 0, camt: 50, samt: 50, csamt: 0 });
});

test("a large inter-state sale to an unregistered buyer is listed on its own (B2CL)", () => {
  const big = invoice({ number: "HR/26-27/0004", placeOfSupply: "27", total: 300000, taxableValue: 285714.29, cgst: 0, sgst: 0, igst: 14285.71, taxBreakup: [{ rate: 5, hsnSac: "1905", taxable: 285714.29, cgst: 0, sgst: 0, igst: 14285.71, tax: 14285.71 }] });
  const { json } = buildGstr1([big], SELLER, "2026-12");

  assert.equal(json.b2cl.length, 1);
  assert.equal(json.b2cl[0].pos, "27");
  assert.equal(json.b2cs.length, 0);
});

test("a credit note to a business goes to cdnr, to a shopper it takes off the B2CS totals", () => {
  const note = b2bInvoice({ number: "HRC/26-27/0001", docType: "credit_note" });
  const retail = invoice({ number: "HRC/26-27/0002", docType: "credit_note", taxableValue: 200, total: 210, cgst: 5, sgst: 5, taxBreakup: [{ rate: 5, hsnSac: "1905", taxable: 200, cgst: 5, sgst: 5, igst: 0, tax: 10 }] });
  const { json } = buildGstr1([invoice(), note, retail], SELLER, "2026-12");

  assert.equal(json.cdnr[0].ctin, BUYER_GSTIN);
  assert.equal(json.cdnr[0].nt[0].ntty, "C");
  assert.equal(json.b2cs[0].txval, 800);
  assert.equal(json.b2cs[0].camt, 20);
});

test("cancelled documents carry no amounts but count in documents issued", () => {
  const cancelled = invoice({ number: "HR/26-27/0002", status: "cancelled" });
  const { json } = buildGstr1([invoice(), cancelled], SELLER, "2026-12");

  assert.equal(json.b2cs[0].txval, 1000);
  assert.deepEqual(json.doc_issue.doc_det[0].docs[0], { num: 1, from: "HR/26-27/0001", to: "HR/26-27/0002", totnum: 2, cancel: 1, net_issue: 1 });
});

test("receipts and bills of supply are not GST sales", () => {
  const { json } = buildGstr1([invoice({ docType: "receipt" }), invoice({ docType: "bill_of_supply" })], SELLER, "2026-12");

  assert.equal(json.b2cs.length, 0);
  assert.equal(json.hsn.data.length, 0);
});

test("the HSN summary is net of credit notes and warns about lines without a code", () => {
  const note = invoice({ number: "HRC/26-27/0001", docType: "credit_note", taxableValue: 200, total: 210, cgst: 5, sgst: 5, taxBreakup: [{ rate: 5, hsnSac: "1905", taxable: 200, cgst: 5, sgst: 5, igst: 0, tax: 10 }], items: [{ name: "Naan", qty: 2, hsnSac: "1905" }] });
  const uncoded = invoice({ number: "HR/26-27/0009", taxBreakup: [{ rate: 5, hsnSac: "", taxable: 1000, cgst: 25, sgst: 25, igst: 0, tax: 50 }] });
  const { json, warnings } = buildGstr1([invoice(), note, uncoded], SELLER, "2026-12");

  assert.equal(json.hsn.data.length, 1);
  assert.equal(json.hsn.data[0].hsn_sc, "1905");
  assert.equal(json.hsn.data[0].txval, 800);
  assert.equal(json.hsn.data[0].qty, 8);
  assert.ok(warnings.some((text) => text.includes("no HSN/SAC")));
});

test("the screen summary adds up by rate, splits B2B and B2C and nets credit notes", () => {
  const note = invoice({ number: "HRC/26-27/0001", docType: "credit_note", taxableValue: 200, total: 210, cgst: 5, sgst: 5, taxBreakup: [{ rate: 5, hsnSac: "1905", taxable: 200, cgst: 5, sgst: 5, igst: 0, tax: 10 }] });
  const summary = summarizeGst(
    [invoice(), b2bInvoice(), note, invoice({ docType: "receipt", number: "RCP/26-27/0001", total: 100 }), invoice({ number: "x", status: "cancelled" })],
    SELLER,
  );

  assert.equal(summary.b2b.count, 1);
  assert.equal(summary.b2c.count, 1);
  assert.equal(summary.creditNotes.count, 1);
  assert.equal(summary.byRate.length, 1);
  assert.equal(summary.byRate[0].taxable, 1800);
  assert.equal(summary.byRate[0].tax, 90);
  assert.equal(summary.net.total, 1890);
  assert.equal(summary.nonGst.receipts.count, 1);
  assert.equal(summary.documents.cancelled, 1);
});
