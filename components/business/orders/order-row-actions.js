import { Receipt, Smartphone, Trash2 } from "lucide-react";
import { canAccess } from "@/lib/auth/permissions";

/* What can be done to one order, for the table row and the phone card. */
export function orderRowActions({ order, upiPayment, completed, me, onPay, openInvoice, setConfirmDelete }) {
  return [
    upiPayment && { label: "Pay Now", icon: Smartphone, onSelect: () => onPay(order) },
    (completed || (order.invoiceId && order.invoiceStatus === "issued")) && {
      label: "View invoice",
      icon: Receipt,
      onSelect: () => openInvoice(order),
    },
    canAccess(me?.permissions, "orders", "delete") && {
      label: "Delete record",
      icon: Trash2,
      onSelect: () => setConfirmDelete({ open: true, order }),
      destructive: true,
    },
  ];
}
