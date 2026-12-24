"use client";

import { useState } from "react";
import { toast } from "sonner";

import Modal from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import { isValidGstin, normalizeGstin } from "@/lib/orders/gst/gstin";
import { inr } from "@/components/pos/shared/pos-utils";

const COLLECT_METHODS = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["other", "Other"]];

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
  "Content-Type": "application/json",
});

/*
 * One dialog for the invoice actions that need an answer:
 *   cancel    void a document, with a reason
 *   convert   turn a receipt / bill of supply into a Tax Invoice (customer GSTIN optional)
 *   dueDate   set or clear the day the invoice falls due
 *   collect   take money from the customer against what they owe on account
 */
export default function InvoiceActionDialog({ action, invoice, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [gstin, setGstin] = useState(invoice?.buyer?.gstin || "");
  const [dueDate, setDueDate] = useState(invoice?.payment?.dueDate || invoice?.dueDate || "");
  const [amount, setAmount] = useState(String(invoice?.payment?.due || ""));
  const [method, setMethod] = useState("cash");
  const [saving, setSaving] = useState(false);

  if (!action || !invoice) return null;

  const cancelling = action === "cancel";
  const taxInvoice = invoice.docType === "tax_invoice";
  const badGstin = action === "convert" && gstin && !isValidGstin(gstin);
  const owed = Number(invoice.payment?.due || 0);
  const collecting = Number(amount);
  const badAmount = action === "collect" && !(collecting > 0 && collecting <= owed + 0.005);

  const request = () => {
    if (action === "collect") {
      return {
        url: `/api/business/customers/${encodeURIComponent(invoice.customerId)}/outstanding`,
        body: { amount: collecting, method, note: `Payment for ${invoice.number}` },
      };
    }

    const url = `/api/business/invoices/${invoice.id}`;

    if (action === "dueDate") return { url, body: { action, dueDate: dueDate || null } };
    if (cancelling) return { url, body: { action, reason } };

    return { url, body: { action, buyerGstin: normalizeGstin(gstin) } };
  };

  const submit = async () => {
    setSaving(true);

    try {
      const { url, body } = request();
      const res = await fetch(url, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(
        {
          cancel: `${invoice.number} cancelled`,
          convert: `Tax invoice ${payload.invoice?.number || ""} issued`,
          dueDate: dueDate ? "Due date saved" : "Due date cleared",
          collect: `${inr(collecting)} collected`,
        }[action],
      );
      onDone();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const titles = {
    cancel: `Cancel ${invoice.number}`,
    convert: `Issue tax invoice for ${invoice.number}`,
    dueDate: `Due date for ${invoice.number}`,
    collect: `Record payment for ${invoice.number}`,
  };
  const saveLabels = { cancel: "Cancel document", convert: "Issue tax invoice", dueDate: "Save due date", collect: "Record payment" };

  return (
    <Modal
      open
      placement="center"
      maxWidth="max-w-md"
      title={titles[action]}
      onClose={onClose}
      onCancel={onClose}
      onSave={submit}
      saving={saving}
      saveDisabled={Boolean(badGstin || badAmount)}
      saveLabel={saveLabels[action]}
      cancelLabel={cancelling ? "Keep" : "Close"}
    >
      {action === "cancel" && (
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
      )}

      {action === "convert" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The {invoice.docType === "receipt" ? "receipt" : "bill of supply"} is cancelled and a Tax Invoice with GST is issued in its place.
          </p>
          <FormField label="Customer GSTIN (optional)" htmlFor="buyer-gstin" error={badGstin ? "This GSTIN is not valid" : ""} hint="Add it for a business customer who claims input credit.">
            <Input id="buyer-gstin" value={gstin} maxLength={15} onChange={(e) => setGstin(normalizeGstin(e.target.value))} />
          </FormField>
        </div>
      )}

      {action === "dueDate" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            An invoice with money still to collect shows as overdue after this day. Leave it empty for no due date.
          </p>
          <FormField label="Due date" htmlFor="due-date">
            <Input id="due-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </FormField>
        </div>
      )}

      {action === "collect" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {invoice.customer?.name || "The customer"} owes {inr(owed)} on this bill. The payment is taken off what they owe on their account, oldest bills first.
          </p>
          <FormField
            label="Amount"
            htmlFor="collect-amount"
            error={badAmount && amount ? `Enter up to ${inr(owed)}` : ""}
          >
            <Input id="collect-amount" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField label="Paid by" htmlFor="collect-method">
            <SelectField ariaLabel="Payment method" value={method} onChange={setMethod} options={COLLECT_METHODS} />
          </FormField>
        </div>
      )}
    </Modal>
  );
}
