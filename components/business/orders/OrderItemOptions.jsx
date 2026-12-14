import { formatOrderItemOptions } from "@/lib/catalog/product-options";

/**
 * One renderer for stored item options. Every order surface passes its own
 * item object here so variants, add-ons, messages and notes never drift.
 *
 * `inline` keeps every option on one full-width line, which is what the POS
 * bill needs; the default stays stacked for the wider order views.
 */
export default function OrderItemOptions({
  item,
  messageLabel = "Message",
  includePrices = false,
  includeNotes = true,
  inline = false,
  className = "",
}) {
  const lines = formatOrderItemOptions(item, {
    messageLabel,
    includePrices,
    includeNotes,
  });

  if (!lines.length) return null;

  if (inline) {
    /*
     * Variant and add-ons share one compact line. A customer message or free
     * note is a different kind of detail and always gets its own line below,
     * otherwise it reads like another paid add-on.
     */
    const baseText = formatOrderItemOptions(
      { ...item, cakeMessage: null, notes: null },
      { messageLabel, includePrices, includeNotes: false },
    ).join(" · ");

    const message = String(item?.cakeMessage || "").trim();
    const note = String(item?.notes || "").trim();

    return (
      <div className={className || "mt-0.5 w-full min-w-0"}>
        {baseText && (
          <div
            title={baseText}
            className="truncate text-[9px] leading-tight text-muted-foreground"
          >
            {baseText}
          </div>
        )}

        {message && (
          <div
            title={`Note: ${message}`}
            className="mt-0.5 block w-full min-w-0 whitespace-normal break-words text-left text-[9px] font-medium leading-tight text-foreground"
          >
            Note: {message}
          </div>
        )}

        {includeNotes && note && (
          <div
            title={`Note: ${note}`}
            className="mt-0.5 block w-full min-w-0 whitespace-normal break-words text-left text-[9px] italic leading-tight text-primary"
          >
            Note: {note}
          </div>
        )}
      </div>
    );
  }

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
