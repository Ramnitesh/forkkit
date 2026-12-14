import { inr } from "./notification-format";

/*
 * Notification item details.
 */
export const metaItems = (meta, notificationType) => {
  const list = Array.isArray(meta?.items) ? meta.items : [];

  if (!list.length) return null;

  const shown = list.slice(0, notificationType === "booking" ? 8 : 3);

  const extra = Math.max(
    0,
    Number(meta?.itemsCount ?? list.length) - shown.length,
  );

  return (
    <div className="mt-1.5 space-y-0.5 rounded-lg bg-white/70 px-2 py-1.5 ring-1 ring-neutral-100">
      {shown.map((item, index) => (
        <div
          key={index}
          className="grid gap-0.5 text-[11px] leading-snug text-neutral-600"
        >
          <p>
            <span className="mr-1 font-semibold text-neutral-800">
              {Number(item.qty) || 1}×
            </span>
            <span className="font-medium text-neutral-800">{item.name}</span>
          </p>
          {item.variantLabel && <p className="pl-4">{item.variantLabel}</p>}
          {item.duration && (
            <p className="pl-4">
              Duration: {item.duration}
              {Number.isFinite(Number(item.duration)) ? " min" : ""}
            </p>
          )}
          {item.addons?.length > 0 && (
            <p className="pl-4">
              Add-ons:{" "}
              {item.addons
                .map((addon) =>
                  addon.price
                    ? `${addon.name} (+${inr(addon.price)})`
                    : addon.name,
                )
                .join(", ")}
            </p>
          )}
          {notificationType === "booking" && item.price > 0 && (
            <p className="pl-4 font-semibold">
              Service price: {inr(item.price)}
            </p>
          )}
        </div>
      ))}

      {extra > 0 && (
        <p className="text-[10px] font-medium text-neutral-400">
          +{extra} more item{extra > 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
};
