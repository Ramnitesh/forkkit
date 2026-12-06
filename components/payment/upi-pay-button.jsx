"use client";

import Link from "next/link";
import { Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getTenantUrl } from "@/lib/navigation";

/**
 * Pay Now button for one unpaid order.
 *
 * Sends the customer to the checkout page (same UPI payment flow used after cart checkout).
 */
export default function UpiPayButton({
  payment,
  label = "Pay Now",
  size = "sm",
  variant = "default",
  className = "",
  orderId = "",
  slug = "",
}) {
  if (!payment?.link || !orderId || !slug) return null;

  return (
    <Button
      asChild
      size={size}
      variant={variant}
      className={className}
      onClick={(event) => event.stopPropagation()}
    >
      <Link href={getTenantUrl(slug, `/account/order/${orderId}/checkout`)}>
        <Smartphone />
        {label}
      </Link>
    </Button>
  );
}
