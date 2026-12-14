"use client";

import { useState } from "react";

import { CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { payForOrder } from "@/lib/payments/order-payment-client";

/** Pay Now for an order that still has a balance to collect online. */
export default function OnlinePayButton({
  slug,
  orderId,
  label = "Pay Now",
  className,
  size = "sm",
  variant = "default",
  onSuccess,
}) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (busy) return;

    setBusy(true);

    try {
      const returnUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/t/${slug}/account/order/${orderId}?payment=returned`
          : undefined;

      const result = await payForOrder({ slug, orderId, returnUrl });

      if (result.paid) {
        toast.success("Payment received. Thank you!");
        onSuccess?.();
        return;
      }

      toast.error(
        result.error || "Payment not completed. Your order is pending payment.",
      );
    } catch (error) {
      toast.error(error.message || "Could not open the payment checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      disabled={busy}
      onClick={handleClick}
    >
      {busy ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Opening payment...
        </>
      ) : (
        <>
          <CreditCard className="mr-2 h-4 w-4" />
          {label}
        </>
      )}
    </Button>
  );
}
