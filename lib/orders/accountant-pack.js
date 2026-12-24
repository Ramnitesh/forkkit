/*
 * The month's papers for the accountant, as one ZIP:
 *
 *   README.txt              what is inside and what to check
 *   sales-register.csv      every document of the month
 *   gst-rate-summary.csv    rate and HSN-wise totals
 *   gstr1-MMYYYY.json       the file the GST offline tool imports for GSTR-1
 *   invoices/*.pdf          each document as an A4 PDF (left out above PDF_LIMIT documents)
 *
 * Not a filing: the accountant should check it first.
 */
import { buildZip } from "../printing/zip-writer.js";
import { invoicePdfBytes, invoicePdfFilename } from "../printing/invoice-pdf-response.js";
import { loadPdfImage } from "../printing/pdf-image.js";
import { buildGstr1, gstPeriod, summarizeGst } from "./gst/gstr1.js";
import { sellerWithDesign } from "./invoice-design.js";
import { normalizeTaxSettings } from "./gst/tax-settings.js";
import { rateSummaryCsv, salesRegisterCsv } from "./invoice-export.js";

export const PDF_LIMIT = 500;

const inr = (value) => `Rs ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function readme({ tenant, settings, month, invoices, summary, warnings, withPdfs }) {
  return [
    `GST papers for ${month}`,
    `Business: ${settings.legalName || tenant?.name || ""}`,
    `GSTIN: ${settings.gstin || "(not set)"}`,
    ``,
    `Documents issued: ${summary.documents.issued} (cancelled: ${summary.documents.cancelled})`,
    `Taxable value (net of credit notes): ${inr(summary.net.taxable)}`,
    `GST (net of credit notes): ${inr(summary.net.tax)}  [CGST ${inr(summary.net.cgst)}, SGST ${inr(summary.net.sgst)}, IGST ${inr(summary.net.igst)}]`,
    `Receipts and bills of supply (no GST): ${summary.nonGst.receipts.count + summary.nonGst.billsOfSupply.count}`,
    ``,
    `Files`,
    `  sales-register.csv      every document, credit notes as negatives`,
    `  gst-rate-summary.csv    totals by HSN/SAC and rate`,
    `  gstr1-*.json            import into the GST offline tool for GSTR-1`,
    withPdfs
      ? `  invoices/               ${invoices.length} documents as A4 PDFs`
      : `  (PDFs are left out: more than ${PDF_LIMIT} documents this month. Download them from the Invoices page.)`,
    ``,
    ...(warnings.length ? [`Check before filing`, ...warnings.map((text) => `  - ${text}`), ``] : []),
    `Notes`,
    `  - Bills of supply and receipts are not in the GSTR-1 file. Bills of supply belong in the nil-rated / exempt table.`,
    `  - Aggregate turnover (gt, cur_gt) is left at 0 in the JSON: fill it in the offline tool.`,
    `  - This pack helps your accountant; it is not a filed return.`,
    ``,
  ].join("\r\n");
}

/**
 * @param {object} args
 * @param {object[]} args.invoices rows of the month (see loadMonthInvoices)
 * @param {object} args.tenant { name, address, phone, email, taxSettings, paymentSettings }
 * @param {string} args.month YYYY-MM
 * @returns {Promise<Buffer>}
 */
export async function buildAccountantPack({ invoices, tenant, month }) {
  const settings = normalizeTaxSettings(tenant?.taxSettings);
  const summary = summarizeGst(invoices, settings);
  const { json, warnings } = buildGstr1(invoices, settings, month);
  const numberById = new Map(invoices.map((invoice) => [invoice.id, invoice.number]));
  const stamp = gstPeriod(month);
  const withPdfs = invoices.length > 0 && invoices.length <= PDF_LIMIT;

  const files = [
    { name: "README.txt", data: readme({ tenant, settings, month, invoices, summary, warnings, withPdfs }) },
    { name: "sales-register.csv", data: `\uFEFF${salesRegisterCsv(invoices, numberById)}` },
    { name: "gst-rate-summary.csv", data: `\uFEFF${rateSummaryCsv(invoices)}` },
    { name: `gstr1-${stamp}.json`, data: JSON.stringify(json, null, 2) },
  ];

  if (withPdfs) {
    /* Each logo, signature and stamp is fetched once for the whole month. */
    const loaded = new Map();
    const image = (url, tenantId) => {
      if (!url) return Promise.resolve(null);
      if (!loaded.has(url)) loaded.set(url, loadPdfImage(url, tenantId));

      return loaded.get(url);
    };

    for (const invoice of invoices) {
      const seller = sellerWithDesign(invoice.seller, tenant?.taxSettings, tenant?.paymentSettings);
      const images = {
        logo: await image(seller.logoUrl, invoice.tenantId),
        signature: await image(seller.signatureUrl, invoice.tenantId),
        stamp: await image(seller.stampUrl, invoice.tenantId),
      };

      files.push({
        name: `invoices/${invoicePdfFilename(invoice)}`,
        data: await invoicePdfBytes(invoice, tenant, { images, withPayment: false }),
      });
    }
  }

  return buildZip(files);
}
