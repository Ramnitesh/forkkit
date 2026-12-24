/*
 * The document the counter chose for this bill (Tax Invoice, Bill of Supply or
 * Receipt) and the buyer's GSTIN. Stored on the order; the invoice reads them
 * when the order is completed.
 */
import { readBillAs } from "@/lib/orders/gst/bill-as";

export function applyBilling({ body, beforeSnapshot, draft }) {
  const billing = readBillAs(body);

  if (billing.error) return { error: billing.error, status: 400 };

  for (const [column, value] of Object.entries(billing.values)) {
    if ((beforeSnapshot[column] || null) === value) continue;

    draft.setParts.push(`"${column}"=$${draft.index++}`);
    draft.values.push(value);
  }

  return {};
}
