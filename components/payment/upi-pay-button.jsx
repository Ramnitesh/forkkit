"use client";

import { useRouter } from "next/navigation";
import { Smartphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getTenantUrl } from "@/lib/business/navigation";

/**
 * Pay Now button for one unpaid order.
 *
 * Sends the customer to the standalone UPI checkout page.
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
  const router = useRouter();

  if (!payment?.link || !orderId || !slug) return null;

  const handleClick = (event) => {
    event.stopPropagation();

    router.push(getTenantUrl(slug, `/account/order/${orderId}/checkout`));
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      onClick={handleClick}
    >
      <Smartphone className="h-4 w-4" />
      {label}
    </Button>
  );
}
