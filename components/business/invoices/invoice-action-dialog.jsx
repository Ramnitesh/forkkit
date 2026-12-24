"use client";

import { useState } from "react";
import { toast } from "sonner";

import Modal from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import FormField from "@/components/common/form-field";
import { isValidGstin, normalizeGstin } from "@/lib/orders/gst/gstin";

/*
 * Cancel a document (with a reason) or turn a receipt / bill of supply into
 * a Tax Invoice (with the customer's GSTIN, which is optional).
 */
export default function InvoiceActionDialog({ action, invoice, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [gstin, setGstin] = useState(invoice?.buyer?.gstin || "");
  const [saving, setSaving] = useState(false);

  if (!action || !invoice) return null;

  const cancelling = action === "cancel";
  const taxInvoice = invoice.docType === "tax_invoice";
  const badGstin = !cancelling && gstin && !isValidGstin(gstin);

  const submit = async () => {
    setSaving(true);

    try {
      const res = await fetch(`/api/business/invoices/${invoice.id}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          cancelling ? { action, reason } : { action, buyerGstin: normalizeGstin(gstin) },
        ),
      });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(cancelling ? `${invoice.number} cancelled` : `Tax invoice ${payload.invoice?.number || ""} issued`);
      onDone();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      placement="center"
      maxWidth="max-w-md"
      title={cancelling ? `Cancel ${invoice.number}` : `Issue tax invoice for ${invoice.number}`}
      onClose={onClose}
      onCancel={onClose}
      onSave={submit}
      saving={saving}
      saveDisabled={Boolean(badGstin)}
      saveLabel={cancelling ? "Cancel document" : "Issue tax invoice"}
      cancelLabel="Keep"
    >
      {cancelling ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {taxInvoice
              ? "A credit note will be issued against this tax invoice. Numbers are never reused."
              : "The document is marked cancelled and stays on record. Numbers are never reused."}
          </p>
          <FormField label="Reason" htmlFor="cancel-reason">
            <Input id="cancel-reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Wrong amount, returned goods…" />
          </FormField>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The {invoice.docType === "receipt" ? "receipt" : "bill of supply"} is cancelled and a Tax Invoice with GST is issued in its place.
          </p>
          <FormField label="Customer GSTIN (optional)" htmlFor="buyer-gstin" error={badGstin ? "This GSTIN is not valid" : ""} hint="Add it for a business customer who claims input credit.">
            <Input id="buyer-gstin" value={gstin} maxLength={15} onChange={(e) => setGstin(normalizeGstin(e.target.value))} />
          </FormField>
        </div>
      )}
    </Modal>
  );
}
