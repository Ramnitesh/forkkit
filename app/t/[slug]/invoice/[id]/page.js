"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Loader2,
  Printer,
  MessageCircle,
  Mail,
  CheckCircle2,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function CustomerInvoicePage() {
  const { slug, id } = useParams();

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug || !id) return;

    const url = new URL(window.location.href);

    const key = url.searchParams.get("key") || "";

    const stored = typeof window !== "undefined"
      ? localStorage.getItem(`indocia-customer-token-${slug}`)
      : null;

    fetch(`/api/tenant/${slug}/invoice/${id}?key=${encodeURIComponent(key)}`, {
      headers: stored ? { Authorization: `Bearer ${stored}` } : {},
    })
      .then(async (r) => {
        const payload = await r.json();

        if (!r.ok) throw new Error(payload.error || "Failed to load invoice");

        return payload;
      })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [slug, id]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-100">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-100 p-4">
        <div className="rounded-2xl bg-white p-8 text-center shadow">
          <XCircle className="mx-auto h-10 w-10 text-red-400" />
          <p className="mt-3 text-sm font-medium">{error || "Invoice not found"}</p>
        </div>
      </main>
    );
  }

  const { invoice, tenant } = data;

  const itemCount = (invoice.items || []).reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );

  const shareMessage = [
    `🧾 *Invoice ${invoice.number}*`,
    ``,
    `🏪 ${tenant?.name || ""}`,
    ``,
    ...(invoice.items || []).map(
      (item) => `🔹 ${item.qty} × ${item.name} — ₹${Number(item.unitPrice || 0) * Number(item.qty || 0)}`,
    ),
    ``,
    `💰 *Total: ${inr(invoice.total)}*`,
    ``,
    `🔗 View: ${window.location.href}`,
  ].join("\n");

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;

  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <style>{`
        @media print {
          body { background: white; }
          .no-print { display: none !important; }
          .invoice-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; max-width: 100% !important; }
        }
      `}</style>

      {/* ACTIONS (hidden when printing) */}
      <div className="no-print mx-auto mb-4 flex max-w-lg justify-center gap-2 px-4">
        <Button
          onClick={() => window.print()}
          className="flex-1 bg-neutral-900 hover:bg-neutral-800"
        >
          <Printer className="mr-2 h-4 w-4" />
          Save as PDF
        </Button>

        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex-1">
          <Button className="w-full bg-green-600 hover:bg-green-700">
            <MessageCircle className="mr-2 h-4 w-4" />
            WhatsApp
          </Button>
        </a>
      </div>

      {/* INVOICE SHEET */}
      <div className="invoice-sheet mx-auto max-w-lg bg-white px-6 py-8 shadow-lg sm:rounded-2xl print:shadow-none">
        {/* HEADER */}
        <div className="flex items-start justify-between gap-4 border-b pb-5">
          <div className="min-w-0">
            <h1 className="text-xl font-black">{tenant?.name || "Invoice"}</h1>

            {tenant?.address && (
              <p className="mt-1 text-xs text-neutral-500">{tenant.address}</p>
            )}

            {tenant?.phone && (
              <p className="text-xs text-neutral-500">📞 {tenant.phone}</p>
            )}

            {tenant?.email && (
              <p className="text-xs text-neutral-500">✉️ {tenant.email}</p>
            )}
          </div>

          <div className="shrink-0 text-right">
            <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
              Invoice
            </div>
            <div className="text-sm font-black">{invoice.number}</div>
            <div className="mt-1 text-xs text-neutral-500">
              {invoice.issuedAt
                ? new Date(invoice.issuedAt).toLocaleDateString("en-IN", {
                    dateStyle: "medium",
                  })
                : ""}
            </div>
            {invoice.status === "issued" ? (
              <span className="mt-1 inline-block rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">
                PAID / ISSUED
              </span>
            ) : (
              <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                CANCELLED
              </span>
            )}
          </div>
        </div>

        {/* BILL TO */}
        <div className="mt-5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
            Billed to
          </div>
          <div className="mt-1 text-sm font-bold">
            {invoice.customer?.name || "Customer"}
          </div>
          {invoice.customer?.phone && (
            <div className="text-xs text-neutral-500">
              +91 {invoice.customer.phone}
            </div>
          )}
          {invoice.customer?.address && (
            <div className="text-xs text-neutral-500">
              {invoice.customer.address}
            </div>
          )}
        </div>

        {/* ITEMS */}
        <table className="mt-5 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-[10px] uppercase tracking-widest text-neutral-400">
              <th className="pb-2 font-bold">Item</th>
              <th className="pb-2 text-center font-bold">Qty</th>
              <th className="pb-2 text-right font-bold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {(invoice.items || []).map((item, index) => (
              <tr key={index} className="border-b border-neutral-100">
                <td className="py-2.5 font-medium">{item.name}</td>
                <td className="py-2.5 text-center text-neutral-500">
                  {item.qty}
                </td>
                <td className="py-2.5 text-right">
                  {inr(Number(item.unitPrice || 0) * Number(item.qty || 0))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* TOTALS */}
        <div className="mt-4 space-y-1.5 text-sm">
          <div className="flex justify-between text-neutral-600">
            <span>Subtotal ({itemCount} item{itemCount !== 1 ? "s" : ""})</span>
            <span>{inr(invoice.subtotal)}</span>
          </div>

          {Number(invoice.deliveryFee) > 0 && (
            <div className="flex justify-between text-neutral-600">
              <span>Delivery</span>
              <span>{inr(invoice.deliveryFee)}</span>
            </div>
          )}

          {Number(invoice.discount) > 0 && (
            <div className="flex justify-between text-green-700">
              <span>Final discount</span>
              <span>−{inr(invoice.discount)}</span>
            </div>
          )}

          {Number(invoice.membershipDiscount) > 0 && (
            <div className="flex justify-between text-green-700">
              <span>Paid via membership amount</span>
              <span>{inr(invoice.membershipDiscount)}</span>
            </div>
          )}

          {invoice.membershipApplied === false && (
            <div className="flex justify-between text-neutral-500">
              <span>Membership not applied</span>
              <span>—</span>
            </div>
          )}

          <div className="flex justify-between border-t pt-2 text-base font-black">
            <span>Total</span>
            <span>{inr(invoice.total)}</span>
          </div>
        </div>

        {/* FOOTER */}
        <div className="mt-8 border-t pt-4 text-center">
          <p className="text-xs text-neutral-400">
            Thank you for your business! 🙏
          </p>
          <p className="mt-1 text-[10px] text-neutral-300">
            Powered by Indocia · Invoice {invoice.number}
          </p>
        </div>
      </div>
    </main>
  );
}
