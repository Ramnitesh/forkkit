import { formatOrderItemOptions } from "@/lib/product-options";

/**
 * One renderer for stored item options. Every order surface passes its own
 * item object here so variants, add-ons, messages and notes never drift.
 */
export default function OrderItemOptions({
  item,
  messageLabel = "Message",
  includePrices = false,
  includeNotes = true,
  className = "",
}) {
  const lines = formatOrderItemOptions(item, {
    messageLabel,
    includePrices,
    includeNotes,
  });

  if (!lines.length) return null;

  return (
    <div className={className || "mt-0.5 space-y-0.5"}>
      {lines.map((line, index) => (
        <div key={`${line}-${index}`} className="text-xs text-muted-foreground">
          {line}
        </div>
      ))}
    </div>
  );
}
