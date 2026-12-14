"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";

/* The UPI payment screenshot for this order. */
export default function PaymentProofDialog({
  proofOpen,
  setProofOpen,
  orderId,
  paymentScreenshot,
  onProofUploaded,
  readOnly,
}) {
  return (
    <Dialog open={proofOpen} onOpenChange={setProofOpen}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>UPI payment proof</DialogTitle>
          <DialogDescription>
            {orderId
              ? `Order ${String(orderId).slice(0, 8).toUpperCase()}`
              : "Payment screenshot"}
          </DialogDescription>
        </DialogHeader>

        {paymentScreenshot ? (
          <a
            href={paymentScreenshot}
            target="_blank"
            rel="noopener noreferrer"
            className="block overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50"
            title="Open payment screenshot"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={paymentScreenshot}
              alt="UPI payment screenshot"
              className="h-64 w-full object-contain"
            />
          </a>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
            No screenshot attached yet.
          </p>
        )}

        {orderId ? (
          <PaymentProofUpload
            mode="business"
            orderId={orderId}
            value={paymentScreenshot}
            onChange={onProofUploaded}
            readOnly={readOnly}
            compact
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
