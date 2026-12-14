"use client";

import UpiPaymentPanel from "@/components/payment/upi-payment-panel";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/* Collecting a UPI payment at the counter: the customer scans this QR. */
export function OrderPayDialog({ payment, customerName, onClose }) {
  return (
    <Dialog open={Boolean(payment)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Collect payment</DialogTitle>
          <DialogDescription>
            Ask {customerName || "the customer"} to scan the code, then check your UPI app that the money arrived.
          </DialogDescription>
        </DialogHeader>
        <UpiPaymentPanel payment={payment} />
      </DialogContent>
    </Dialog>
  );
}
