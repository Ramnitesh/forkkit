import { ClipboardList, ReceiptText, Sparkles, XCircle } from "lucide-react";

/*
 * Notification toast styles.
 */
export const toastStyles = (type) =>
  type === "cancellation"
    ? {
        chip: "bg-rose-100 text-rose-700",
        bar: "from-rose-500 to-red-600",
        icon: XCircle,
        kicker: "Order cancelled",
        kickerText: "text-rose-700",
      }
    : type === "payment"
      ? {
          chip: "bg-emerald-100 text-emerald-600",
          bar: "from-emerald-500 to-teal-500",
          icon: ReceiptText,
          kicker: "Payment received",
          kickerText: "text-emerald-600",
        }
      : type === "booking"
        ? {
            chip: "bg-violet-100 text-violet-600",
            bar: "from-violet-500 to-fuchsia-500",
            icon: Sparkles,
            kicker: "New booking",
            kickerText: "text-violet-600",
          }
        : {
            chip: "bg-primary/10 text-primary",
            bar: "from-orange-500 to-rose-500",
            icon: ClipboardList,
            kicker: "New order",
            kickerText: "text-primary",
          };
