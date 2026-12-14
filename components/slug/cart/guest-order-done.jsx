"use client";

import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import UpiPaymentPanel from "@/components/payment/upi-payment-panel";
import { getTenantUrl } from "@/lib/business/navigation";

/* A guest has no account page, so the confirmation and payment stay here. */
export function GuestOrderDone({ slug, order, brandSolidStyle }) {
  return (
    <div className="mx-auto max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
      <div>
        <h2 className="text-lg font-bold text-slate-900">Order placed</h2>
        <p className="mt-1 text-sm text-slate-600">
          Order #{order.orderId.slice(0, 8).toUpperCase()} · Table {order.tableNumber} · ₹
          {Number(order.total).toLocaleString("en-IN")}
        </p>
        {!order.upiPayment && (
          <p className="mt-1 text-sm text-slate-600">Please pay at the counter.</p>
        )}
      </div>

      {order.upiPayment && (
        <div className="text-left">
          <UpiPaymentPanel payment={order.upiPayment} />
        </div>
      )}

      {order.whatsappUrl && (
        <a
          href={order.whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="block rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
        >
          Send on WhatsApp
        </a>
      )}

      <Link
        href={getTenantUrl(slug, "/")}
        className="block rounded-lg px-4 py-2.5 text-sm font-semibold text-white"
        style={brandSolidStyle}
      >
        Order something else
      </Link>
    </div>
  );
}
