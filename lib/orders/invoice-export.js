/*
 * GST sales register and rate-wise summary as CSV, from invoice rows.
 * Credit notes count as negative so the totals reconcile with what was
 * actually collected. Cancelled documents are listed but carry no amounts.
 */

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

/** Quote a cell, and defuse spreadsheet formulas in text a customer typed. */
export function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);

  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;

  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const toCsv = (rows) => rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

const sign = (invoice) =>
  invoice.status === "cancelled" ? 0 : invoice.docType === "credit_note" ? -1 : 1;

const date = (value) => (value ? String(value).slice(0, 10) : "");

export function salesRegisterCsv(invoices, numberById = new Map()) {
  const head = [
    "Document no", "Date", "Type", "Status", "Customer", "Buyer GSTIN", "Place of supply",
    "Taxable value", "CGST", "SGST", "IGST", "Round off", "Total", "Against document",
  ];

  const rows = invoices.map((invoice) => {
    const k = sign(invoice);

    return [
      invoice.number, date(invoice.issuedAt), invoice.docType || "receipt", invoice.status,
      invoice.buyer?.name || invoice.customer?.name || "", invoice.buyer?.gstin || "",
      invoice.placeOfSupply || "",
      money(k * (invoice.taxableValue || 0)), money(k * (invoice.cgst || 0)),
      money(k * (invoice.sgst || 0)), money(k * (invoice.igst || 0)),
      money(k * (invoice.roundOff || 0)), money(k * (invoice.total || 0)),
      numberById.get(invoice.refInvoiceId) || "",
    ];
  });

  return toCsv([head, ...rows]);
}

/** One row per GST rate + HSN/SAC across the period (GSTR-1 style HSN summary). */
export function rateSummaryCsv(invoices) {
  const groups = new Map();

  for (const invoice of invoices) {
    const k = sign(invoice);

    if (!k || !Array.isArray(invoice.taxBreakup)) continue;

    for (const part of invoice.taxBreakup) {
      const key = `${part.hsnSac || ""}|${part.rate}`;
      const group = groups.get(key) || { hsnSac: part.hsnSac || "", rate: part.rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };

      group.taxable += k * part.taxable;
      group.cgst += k * part.cgst;
      group.sgst += k * part.sgst;
      group.igst += k * part.igst;
      groups.set(key, group);
    }
  }

  const rows = [...groups.values()]
    .sort((a, b) => a.rate - b.rate || a.hsnSac.localeCompare(b.hsnSac))
    .map((g) => [g.hsnSac, g.rate, money(g.taxable), money(g.cgst), money(g.sgst), money(g.igst), money(g.cgst + g.sgst + g.igst)]);

  return toCsv([["HSN/SAC", "Rate %", "Taxable value", "CGST", "SGST", "IGST", "Total tax"], ...rows]);
}
