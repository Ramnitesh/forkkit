"use client";

import { ExternalLink, X } from "lucide-react";
import { toast } from "sonner";
import { timeAgo, inr } from "./notification-format";
import BookingNotificationDetails from "./booking-notification-details";

export default function NotificationToast({
  id,
  notification,
  styles,
  TypeIcon,
  meta,
  customerName,
  detail,
  items,
  extraItems,
  goToLink,
}) {
  return (
    <div
      role="status"
      className="pointer-events-auto relative flex w-[390px] max-w-[calc(100vw-1.5rem)] items-start gap-3 overflow-hidden rounded-2xl border border-neutral-200/80 bg-white p-3.5 pl-4 text-left shadow-[0_16px_48px_-12px_rgba(15,23,42,0.32)] ring-1 ring-black/[0.03] transition"
    >
      <span
        className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${styles.bar}`}
      />

      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-black/[0.03] ${styles.chip}`}
      >
        <TypeIcon className="h-5 w-5" />
      </span>

      <button
        type="button"
        onClick={() => {
          toast.dismiss(id);
          goToLink(notification.link);
        }}
        className="min-w-0 flex-1 rounded-md pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={`Open notification: ${notification.title}`}
      >
        <span className="flex items-center gap-2">
          <span
            className={`text-[9px] font-bold uppercase tracking-[0.12em] ${styles.kickerText}`}
          >
            {styles.kicker}
          </span>
          <span className="ml-auto shrink-0 text-[10px] font-medium text-neutral-400">
            {timeAgo(notification.createdAt)}
          </span>
        </span>

        <span className="mt-0.5 block truncate text-[13px] font-bold leading-snug text-neutral-900">
          {customerName}
        </span>

        {detail && (
          <span className="mt-0.5 block truncate text-[11px] font-medium text-neutral-500">
            {detail}
          </span>
        )}

        {(meta.phone || meta.address) && (
          <span className="mt-1 grid gap-0.5 text-[10px] leading-snug text-neutral-500">
            {meta.phone && <span>Phone: {meta.phone}</span>}
            {meta.address && (
              <span className="line-clamp-2">Address: {meta.address}</span>
            )}
          </span>
        )}

        {notification.type === "booking" && (
          <BookingNotificationDetails meta={meta} />
        )}

        {items.length > 0 && (
          <span className="mt-2 grid gap-1 rounded-lg bg-neutral-50 px-2 py-1.5">
            {items.map((item, index) => (
              <span
                key={index}
                className="grid gap-0.5 text-[11px] leading-snug text-neutral-600"
              >
                <span>
                  <span className="font-bold text-neutral-800">
                    {Number(item.qty) || 1}×
                  </span>{" "}
                  <span className="font-medium text-neutral-800">
                    {item.name}
                  </span>
                </span>
                {item.variantLabel && (
                  <span className="pl-4">{item.variantLabel}</span>
                )}
                {item.duration && (
                  <span className="pl-4">
                    Duration: {item.duration}
                    {Number.isFinite(Number(item.duration)) ? " min" : ""}
                  </span>
                )}
                {item.addons?.length > 0 && (
                  <span className="pl-4">
                    Add-ons:{" "}
                    {item.addons
                      .map((addon) =>
                        addon.price
                          ? `${addon.name} (+${inr(addon.price)})`
                          : addon.name,
                      )
                      .join(", ")}
                  </span>
                )}
                {notification.type === "booking" && item.price > 0 && (
                  <span className="pl-4 font-semibold">
                    Service price: {inr(item.price)}
                  </span>
                )}
              </span>
            ))}

            {extraItems > 0 && (
              <span className="text-[10px] font-medium text-neutral-400">
                +{extraItems} more item{extraItems > 1 ? "s" : ""}
              </span>
            )}
          </span>
        )}

        {(meta.total !== undefined || meta.amount !== undefined) && (
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            {meta.amount !== undefined && (
              <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-100">
                {inr(meta.amount)} received
              </span>
            )}
            {meta.total !== undefined && (
              <span className="rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-bold text-neutral-700">
                Order {inr(meta.total)}
              </span>
            )}
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-400">
              View
              <ExternalLink className="h-3 w-3" />
            </span>
          </span>
        )}
      </button>

      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => toast.dismiss(id)}
        className="absolute right-2 top-2 rounded-full p-1 text-neutral-300 transition hover:bg-neutral-100 hover:text-neutral-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
