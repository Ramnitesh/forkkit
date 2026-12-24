/*
 * Monthly GST reports from the invoices of one month:
 *
 *   summarizeGst(invoices, settings)   totals for the screen: by rate, B2B / B2C, credit notes
 *   buildGstr1(invoices, settings, m)  the JSON file the GST offline tool imports for GSTR-1
 *
 * Only Tax Invoices and Credit Notes are GST sales. Receipts and Bills of
 * Supply carry no tax and are counted separately (a Bill of Supply belongs in
 * the nil-rated / exempt table of the return, which the accountant fills in).
 * Cancelled documents carry no amounts; they only count in the documents issued table.
 *
 * Pure functions: rows in, figures out. A file for the accountant, not a filing:
 * the accountant should check it (see docs/backend/gst-invoicing.md).
 */
import { isValidGstin } from "./gstin.js";

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Invoices above this to an unregistered buyer in another state are reported one by one (B2C large). */
export const B2CL_LIMIT = 250000;

/** "2026-12" -> the month's start and end as ISO moments (India time), or null. */
export function monthBounds(month) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(month || ""));

  if (!match) return null;

  const year = Number(match[1]);
  const index = Number(match[2]) - 1;
  const start = new Date(Date.UTC(year, index, 1) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(year, index + 1, 1) - IST_OFFSET_MS - 1);

  return { start: start.toISOString(), end: end.toISOString(), year, month: index + 1 };
}

/** The return period as GST writes it: 2026-12 -> "122026" (empty for a bad month). */
export function gstPeriod(month) {
  const bounds = monthBounds(month);

  return bounds ? `${String(bounds.month).padStart(2, "0")}${bounds.year}` : "";
}

/** dd-mm-yyyy in India time, the date format of the offline tool. */
function gstDate(value) {
  const day = new Date(new Date(value).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

  return `${day.slice(8, 10)}-${day.slice(5, 7)}-${day.slice(0, 4)}`;
}

const isGstDoc = (invoice) => invoice.docType === "tax_invoice" || invoice.docType === "credit_note";
const sign = (invoice) => (invoice.docType === "credit_note" ? -1 : 1);

/** The tax of one document by rate: [{ rate, taxable, cgst, sgst, igst }]. */
function taxByRate(invoice) {
  const groups = new Map();

  for (const part of Array.isArray(invoice.taxBreakup) ? invoice.taxBreakup : []) {
    const rate = Number(part.rate) || 0;
    const group = groups.get(rate) || { rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };

    group.taxable = money(group.taxable + Number(part.taxable || 0));
    group.cgst = money(group.cgst + Number(part.cgst || 0));
    group.sgst = money(group.sgst + Number(part.sgst || 0));
    group.igst = money(group.igst + Number(part.igst || 0));
    groups.set(rate, group);
  }

  return [...groups.values()].sort((a, b) => a.rate - b.rate);
}

const buyerGstin = (invoice) => {
  const gstin = String(invoice.buyer?.gstin || "").toUpperCase();

  return isValidGstin(gstin) ? gstin : "";
};

const placeOfSupply = (invoice, settings) => String(invoice.placeOfSupply || settings.stateCode || "").padStart(2, "0");

/** B2B (buyer GSTIN), B2CL (large inter-state, unregistered) or B2CS (everything else). */
function channelOf(invoice, settings) {
  if (buyerGstin(invoice)) return "b2b";

  const interState = placeOfSupply(invoice, settings) !== String(settings.stateCode || "").padStart(2, "0");

  return interState && Number(invoice.total) > B2CL_LIMIT ? "b2cl" : "b2cs";
}

/* ------------------------------------------------------------------ */
/* Screen summary                                                      */
/* ------------------------------------------------------------------ */

const blank = () => ({ count: 0, taxable: 0, tax: 0, total: 0 });

function add(bucket, invoice, k) {
  bucket.count += 1;
  bucket.taxable = money(bucket.taxable + k * Number(invoice.taxableValue || 0));
  bucket.tax = money(bucket.tax + k * (Number(invoice.cgst || 0) + Number(invoice.sgst || 0) + Number(invoice.igst || 0)));
  bucket.total = money(bucket.total + k * Number(invoice.total || 0));
}

export function summarizeGst(invoices, settings = {}) {
  const issued = invoices.filter((invoice) => invoice.status === "issued");
  const rates = new Map();
  const summary = {
    byRate: [],
    b2b: blank(),
    b2c: blank(),
    creditNotes: blank(),
    net: { taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0, total: 0 },
    nonGst: { receipts: blank(), billsOfSupply: blank() },
    documents: { issued: 0, cancelled: invoices.filter((invoice) => invoice.status === "cancelled").length },
  };

  for (const invoice of issued) {
    summary.documents.issued += 1;

    if (!isGstDoc(invoice)) {
      add(invoice.docType === "bill_of_supply" ? summary.nonGst.billsOfSupply : summary.nonGst.receipts, invoice, 1);
      continue;
    }

    const k = sign(invoice);

    if (k < 0) add(summary.creditNotes, invoice, 1);
    else add(buyerGstin(invoice) ? summary.b2b : summary.b2c, invoice, 1);

    for (const part of taxByRate(invoice)) {
      const row = rates.get(part.rate) || { rate: part.rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, tax: 0 };

      row.taxable = money(row.taxable + k * part.taxable);
      row.cgst = money(row.cgst + k * part.cgst);
      row.sgst = money(row.sgst + k * part.sgst);
      row.igst = money(row.igst + k * part.igst);
      row.tax = money(row.cgst + row.sgst + row.igst);
      rates.set(part.rate, row);
    }

    summary.net.total = money(summary.net.total + k * Number(invoice.total || 0));
  }

  summary.byRate = [...rates.values()].sort((a, b) => a.rate - b.rate);

  for (const row of summary.byRate) {
    summary.net.taxable = money(summary.net.taxable + row.taxable);
    summary.net.cgst = money(summary.net.cgst + row.cgst);
    summary.net.sgst = money(summary.net.sgst + row.sgst);
    summary.net.igst = money(summary.net.igst + row.igst);
    summary.net.tax = money(summary.net.tax + row.tax);
  }

  return summary;
}

/* ------------------------------------------------------------------ */
/* GSTR-1 offline tool JSON                                            */
/* ------------------------------------------------------------------ */

const itemDetail = (part) => ({
  rt: part.rate,
  txval: part.taxable,
  iamt: part.igst,
  camt: part.cgst,
  samt: part.sgst,
  csamt: 0,
});

const items = (invoice, k = 1) =>
  taxByRate(invoice).map((part, index) => ({
    num: index + 1,
    itm_det: itemDetail({ ...part, taxable: money(k * part.taxable), cgst: money(k * part.cgst), sgst: money(k * part.sgst), igst: money(k * part.igst) }),
  }));

function documentRanges(invoices, docType) {
  const docs = invoices.filter((invoice) => invoice.docType === docType);

  if (!docs.length) return null;

  const numbers = docs.map((invoice) => invoice.number).sort();
  const cancelled = docs.filter((invoice) => invoice.status === "cancelled").length;

  return { from: numbers[0], to: numbers[numbers.length - 1], totnum: docs.length, cancel: cancelled, net_issue: docs.length - cancelled };
}

/**
 * @param {object[]} invoices every document issued in the month (any status, any type)
 * @param {object} settings the business's tax settings (gstin, stateCode)
 * @param {string} month YYYY-MM
 * @returns {{ json: object, warnings: string[] }}
 */
export function buildGstr1(invoices, settings = {}, month = "") {
  const bounds = monthBounds(month);
  const warnings = [];
  const b2b = new Map();
  const b2cl = new Map();
  const b2cs = new Map();
  const cdnr = new Map();
  const cdnur = [];
  const hsn = new Map();

  if (!settings.gstin) warnings.push("Your GSTIN is not set in Settings, Tax & invoices.");

  const sellerState = String(settings.stateCode || "").padStart(2, "0");
  const live = invoices.filter((invoice) => invoice.status === "issued" && isGstDoc(invoice));
  let noHsn = 0;

  for (const invoice of live) {
    const pos = placeOfSupply(invoice, settings);
    const channel = channelOf(invoice, settings);
    const ctin = buyerGstin(invoice);

    if (invoice.docType === "tax_invoice") {
      const line = { inum: invoice.number, idt: gstDate(invoice.issuedAt), val: money(invoice.total), itms: items(invoice) };

      if (channel === "b2b") {
        if (!b2b.has(ctin)) b2b.set(ctin, []);
        b2b.get(ctin).push({ ...line, pos, rchrg: "N", inv_typ: "R" });
      } else if (channel === "b2cl") {
        if (!b2cl.has(pos)) b2cl.set(pos, []);
        b2cl.get(pos).push({ inum: line.inum, idt: line.idt, val: line.val, itms: line.itms.map((entry) => ({ num: entry.num, itm_det: { rt: entry.itm_det.rt, txval: entry.itm_det.txval, iamt: entry.itm_det.iamt, csamt: 0 } })) });
      }
    } else if (channel === "b2b") {
      if (!cdnr.has(ctin)) cdnr.set(ctin, []);
      cdnr.get(ctin).push({ ntty: "C", nt_num: invoice.number, nt_dt: gstDate(invoice.issuedAt), val: money(invoice.total), pos, rchrg: "N", inv_typ: "R", itms: items(invoice) });
    } else if (channel === "b2cl") {
      cdnur.push({ typ: "B2CL", ntty: "C", nt_num: invoice.number, nt_dt: gstDate(invoice.issuedAt), val: money(invoice.total), pos, itms: items(invoice).map((entry) => ({ num: entry.num, itm_det: { rt: entry.itm_det.rt, txval: entry.itm_det.txval, iamt: entry.itm_det.iamt, csamt: 0 } })) });
    }

    /* Everything unregistered and not large: one line per place of supply and rate; credit notes take off. */
    if (channel === "b2cs") {
      const k = sign(invoice);

      for (const part of taxByRate(invoice)) {
        const key = `${pos}|${part.rate}`;
        const row = b2cs.get(key) || { sply_ty: pos === sellerState ? "INTRA" : "INTER", rt: part.rate, typ: "OE", pos, txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 };

        row.txval = money(row.txval + k * part.taxable);
        row.iamt = money(row.iamt + k * part.igst);
        row.camt = money(row.camt + k * part.cgst);
        row.samt = money(row.samt + k * part.sgst);
        b2cs.set(key, row);
      }
    }

    /* HSN / SAC summary of all GST sales, net of credit notes. */
    const k = sign(invoice);
    const quantities = new Map();

    for (const item of Array.isArray(invoice.items) ? invoice.items : []) {
      const code = String(item.hsnSac || "");

      if (!code) continue;

      const entry = quantities.get(code) || { qty: 0, name: String(item.name || "").slice(0, 30) };

      entry.qty += Number(item.qty) || 0;
      quantities.set(code, entry);
    }

    for (const part of Array.isArray(invoice.taxBreakup) ? invoice.taxBreakup : []) {
      const code = String(part.hsnSac || "");

      if (!code) {
        if (Number(part.taxable) > 0) noHsn += 1;
        continue;
      }

      const key = `${code}|${Number(part.rate) || 0}`;
      const row = hsn.get(key) || { hsn_sc: code, desc: quantities.get(code)?.name || "", uqc: "NOS", qty: 0, val: 0, txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0, rt: Number(part.rate) || 0 };
      const tax = Number(part.cgst || 0) + Number(part.sgst || 0) + Number(part.igst || 0);

      row.qty = money(row.qty + k * (quantities.get(code)?.qty || 0));
      row.txval = money(row.txval + k * Number(part.taxable || 0));
      row.val = money(row.val + k * (Number(part.taxable || 0) + tax));
      row.iamt = money(row.iamt + k * Number(part.igst || 0));
      row.camt = money(row.camt + k * Number(part.cgst || 0));
      row.samt = money(row.samt + k * Number(part.sgst || 0));
      hsn.set(key, row);
    }
  }

  if (noHsn) warnings.push(`${noHsn} tax line(s) have no HSN/SAC and are left out of the HSN summary. Add the codes on the products.`);

  const docIssue = [];
  const taxInvoices = documentRanges(invoices, "tax_invoice");
  const creditNotes = documentRanges(invoices, "credit_note");

  if (taxInvoices) docIssue.push({ doc_num: 1, docs: [{ num: 1, ...taxInvoices }] });
  if (creditNotes) docIssue.push({ doc_num: 5, docs: [{ num: 1, ...creditNotes }] });

  const json = {
    gstin: settings.gstin || "",
    fp: gstPeriod(month),
    gt: 0,
    cur_gt: 0,
    b2b: [...b2b].map(([ctin, inv]) => ({ ctin, inv })),
    b2cl: [...b2cl].map(([pos, inv]) => ({ pos, inv })),
    b2cs: [...b2cs.values()].filter((row) => row.txval || row.iamt || row.camt || row.samt),
    cdnr: [...cdnr].map(([ctin, nt]) => ({ ctin, nt })),
    cdnur,
    hsn: { data: [...hsn.values()].map((row, index) => ({ num: index + 1, ...row })) },
    doc_issue: { doc_det: docIssue },
  };

  return { json, warnings };
}
