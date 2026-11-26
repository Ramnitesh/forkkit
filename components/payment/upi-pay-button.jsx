"use client";

import { useState } from "react";
import { Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import UpiPaymentPanel from "@/components/payment/upi-payment-panel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * The UPI payment sheet shared by the Pay Now button and the account order
 * page. The store's own UPI ID from Settings -> Payments is the payee; no
 * gateway is involved. The same content is rendered on the standalone
 * /account/order/[id]/checkout route after a cart checkout.
 */
export function UpiPaymentDialog({
  payment,
  open,
  onOpenChange,
  orderId,
  slug,
  phone,
  proofValue,
  onProofChange,
  onProofUploaded,
}) {
  if (!payment?.link) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pay with UPI</DialogTitle>
        </DialogHeader>

        <UpiPaymentPanel
          payment={payment}
          orderId={orderId}
          slug={slug}
          phone={phone}
          proofValue={proofValue}
          onProofChange={onProofChange}
          onProofUploaded={onProofUploaded}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Pay Now button for one unpaid order.
 *
 * Renders nothing when UPI is not configured or nothing is due, so callers can
 * place it on every row without their own guard.
 */
export default function UpiPayButton({
  payment,
  label = "Pay Now",
  size = "sm",
  variant = "default",
  className = "",
}) {
  const [open, setOpen] = useState(false);

  if (!payment?.link) return null;

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        className={className}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <Smartphone />
        {label}
      </Button>

      <UpiPaymentDialog payment={payment} open={open} onOpenChange={setOpen} />
    </>
  );
}
