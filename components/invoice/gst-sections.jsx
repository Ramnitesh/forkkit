import { DOC_TYPE_LABELS, isLegacyTaxedInvoice } from "@/lib/orders/gst/doc-type";
import { stateName } from "@/lib/orders/gst/state-codes";
import { amountInWords } from "@/lib/orders/gst/amount-in-words";

const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "Tax Invoice", "Bill of Supply", "Receipt", "Credit Note". Old rows have no type. */
export function docTitle(invoice) {
  if (isLegacyTaxedInvoice(invoice)) return DOC_TYPE_LABELS.tax_invoice;

  return DOC_TYPE_LABELS[invoice?.docType] || DOC_TYPE_LABELS.receipt;
}

/** GSTIN, PAN and licence numbers under the business name. */
export function SellerIdentity({ invoice }) {
  const seller = invoice?.seller;

  if (!seller) return null;

  return (
    <div className="mt-1 space-y-0.5 text-[10px] text-neutral-700">
      {seller.gstin && <p className="font-semibold">GSTIN: {seller.gstin}</p>}
      {seller.pan && <p>PAN: {seller.pan}</p>}
      {(seller.licences || []).map((licence) => (
        <p key={licence.label}>
          {licence.label}: {licence.number}
        </p>
      ))}
    </div>
  );
}

/** Buyer GSTIN and place of supply, for B2B and inter-state bills. */
export function BuyerIdentity({ invoice }) {
  const buyer = invoice?.buyer;
  const place = stateName(invoice?.placeOfSupply);

  if (!buyer?.gstin && !place) return null;

  return (
    <>
      {buyer?.gstin && (
        <div className="flex justify-between gap-3">
          <span className="text-neutral-600">BUYER GSTIN:</span>
          <span className="text-right font-bold text-neutral-950">{buyer.gstin}</span>
        </div>
      )}
      {place && invoice.docType === "tax_invoice" && (
        <div className="flex justify-between gap-3">
          <span className="text-neutral-600">PLACE OF SUPPLY:</span>
          <span className="text-right font-bold text-neutral-950">
            {place} ({invoice.placeOfSupply})
          </span>
        </div>
      )}
    </>
  );
}

/** Credit-note reference line. */
export function CreditNoteReason({ invoice }) {
  if (invoice?.docType !== "credit_note") return null;

  return (
    <>
      {invoice.refInvoiceNumber && (
        <div className="flex justify-between gap-3 font-mono text-[10px]">
          <span className="text-neutral-600">AGAINST INVOICE:</span>
          <span className="text-right font-bold text-neutral-950">{invoice.refInvoiceNumber}</span>
        </div>
      )}
      <div className="flex justify-between gap-3 font-mono text-[10px]">
        <span className="text-neutral-600">REASON:</span>
        <span className="text-right font-bold text-neutral-950">{invoice.reason || "Cancelled"}</span>
      </div>
    </>
  );
}

/**
 * Taxable value, CGST / SGST / IGST, the rate-wise table and the total in
 * words. Renders nothing for receipts and bills of supply (no GST charged).
 */
export function GstSummary({ invoice }) {
  if (invoice?.docType !== "tax_invoice" && invoice?.docType !== "credit_note") return null;

  const breakup = Array.isArray(invoice.taxBreakup) ? invoice.taxBreakup : [];
  const interState = Number(invoice.igst) > 0;
  const gross =
    Number(invoice.subtotal) - Number(invoice.discount) + Number(invoice.deliveryFee);
  const included = Math.abs(gross - Number(invoice.total)) < 0.06;
  const row = (label, value, strong) => (
    <div className={`flex justify-between ${strong ? "font-bold text-neutral-900" : "text-neutral-700"}`}>
      <span>{label}</span>
      <span>{inr(value)}</span>
    </div>
  );

  return (
    <section className="space-y-1 pt-1 font-mono text-[10px]">
      {row("TAXABLE VALUE:", invoice.taxableValue, true)}
      {interState ? row("IGST:", invoice.igst) : (<>{row("CGST:", invoice.cgst)}{row("SGST:", invoice.sgst)}</>)}
      {Number(invoice.roundOff) !== 0 && row("ROUND OFF:", invoice.roundOff)}
      {included && <p className="text-[9px] text-neutral-500">GST is included in the amounts above.</p>}

      {breakup.length > 0 && (
        <table className="mt-1 w-full border-collapse text-[9px]">
          <thead>
            <tr className="border-b border-neutral-900 text-left font-sans font-black uppercase">
              <th className="py-0.5">HSN/SAC</th>
              <th className="py-0.5 text-right">Rate</th>
              <th className="py-0.5 text-right">Taxable</th>
              <th className="py-0.5 text-right">{interState ? "IGST" : "CGST+SGST"}</th>
            </tr>
          </thead>
          <tbody>
            {breakup.map((group) => (
              <tr key={`${group.rate}-${group.hsnSac}`}>
                <td className="py-0.5">{group.hsnSac || "-"}</td>
                <td className="py-0.5 text-right">{group.rate}%</td>
                <td className="py-0.5 text-right">{inr(group.taxable)}</td>
                <td className="py-0.5 text-right">{inr(group.tax)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function TotalInWords({ invoice }) {
  if (!invoice || invoice.docType === "receipt" || !invoice.docType) return null;

  return (
    <p className="mt-1.5 font-mono text-[9px] font-semibold uppercase text-neutral-700">
      {amountInWords(invoice.total)}
    </p>
  );
}

/** Footer note, terms and signatory from the seller snapshot. */
export function InvoiceFooterNotes({ invoice }) {
  const seller = invoice?.seller;

  if (!seller?.footerNote && !seller?.termsNote && !seller?.signatoryName && !seller?.signatureUrl && !seller?.stampUrl) return null;

  return (
    <div className="mt-2 space-y-1 border-t border-dashed border-neutral-400 pt-2 text-[9px] text-neutral-600">
      {seller.termsNote && <p>{seller.termsNote}</p>}
      {seller.footerNote && <p className="font-semibold">{seller.footerNote}</p>}
      {(seller.signatoryName || seller.signatureUrl || seller.stampUrl) && (
        <div className="pt-3 text-right font-semibold text-neutral-800">
          {seller.signatoryName && <p>For {seller.name}</p>}
          {(seller.stampUrl || seller.signatureUrl) && (
            <div className="my-1 flex items-center justify-end gap-2">
              {seller.stampUrl && <img src={seller.stampUrl} alt="Stamp" className="max-h-14 max-w-[45%] object-contain" />}
              {seller.signatureUrl && <img src={seller.signatureUrl} alt="Signature" className="max-h-10 max-w-[45%] object-contain" />}
            </div>
          )}
          {seller.signatoryName && <p>{seller.signatoryName}</p>}
        </div>
      )}
    </div>
  );
}
