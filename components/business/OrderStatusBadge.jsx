import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getOrderStatusLabel } from "@/lib/orders/order-status";
import {
  kindForMode,
  getStatusLabel,
} from "@/lib/orders/order-status-config";

/**
 * Colour per order status, so the state of a record is readable at a glance
 * in a long list rather than requiring a second look at the text.
 *
 * Hues are chosen to reflect meaning and to stay distinguishable from each
 * other: pending is the "needs attention" amber, completed is the settled
 * green, cancelled is the muted red, and the in-between kitchen states each
 * get their own cool/warm hue.
 */
export const STATUS_STYLES = {
  pending:
    "bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800",
  confirmed:
    "bg-sky-100 text-sky-800 border-sky-200 hover:bg-sky-100 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-800",
  preparing:
    "bg-violet-100 text-violet-800 border-violet-200 hover:bg-violet-100 dark:bg-violet-950 dark:text-violet-200 dark:border-violet-800",
  ready:
    "bg-teal-100 text-teal-800 border-teal-200 hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-200 dark:border-teal-800",
  in_transit:
    "bg-indigo-100 text-indigo-800 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-200 dark:border-indigo-800",
  delivered:
    "bg-green-100 text-green-800 border-green-200 hover:bg-green-100 dark:bg-green-950 dark:text-green-200 dark:border-green-800",
  completed:
    "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800",
  cancelled:
    "bg-red-100 text-red-800 border-red-200 hover:bg-red-100 line-through dark:bg-red-950 dark:text-red-200 dark:border-red-800",
};

// Neutral fallback for a status outside the known vocabulary, so an
// unexpected value is still legible rather than rendering unstyled.
export const FALLBACK_STYLE =
  "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600";

export const STATUS_DOT_STYLES = {
  pending: "bg-amber-500",
  confirmed: "bg-sky-500",
  preparing: "bg-violet-500",
  ready: "bg-teal-500",
  in_transit: "bg-indigo-500",
  delivered: "bg-green-500",
  completed: "bg-emerald-500",
  cancelled: "bg-red-500",
};

export default function OrderStatusBadge({ status, className, config = null, mode = null }) {
  const normalized = String(status || "pending").trim().toLowerCase();

  /*
   * With a tenant config passed in, the label follows the business type's
   * workflow (lib/orders/order-status-config.js) - the chip's colour stays keyed on
   * the canonical status so list scanning never changes meaning. Without a
   * config this falls back to canonical labels, as before.
   */
  const label = config
    ? getStatusLabel(config, kindForMode(mode), normalized) ||
      getOrderStatusLabel(normalized)
    : getOrderStatusLabel(normalized);

  return (
    <Badge
      variant="outline"
      className={cn(
        STATUS_STYLES[normalized] || FALLBACK_STYLE,
        className,
      )}
    >
      {label}
    </Badge>
  );
}
