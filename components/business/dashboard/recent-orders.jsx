import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { inr, formatShortDate, itemSummary } from "@/components/business/dashboard/format";

export default function RecentOrders({ recent, labels, isService, canViewOrders }) {
  return (
    <Card className="rounded-xl p-4 shadow-none">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{labels.recentTitle}</h3>

        {canViewOrders && (
          <Link
            href="/business/orders"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            View all
            <ArrowRight className="h-3 w-3" />
          </Link>
        )}
      </div>

      {recent.length === 0 ? (
        <p className="rounded-md bg-muted px-3 py-4 text-center text-[11px] text-muted-foreground">
          {labels.noRecent}
        </p>
      ) : (
        <div className="divide-y">
          {recent.slice(0, 4).map((o) => (
            <Link
              key={o.id}
              href={withReturnTo(
                `/business/orders?view=pos&orderId=${encodeURIComponent(o.id)}`,
                "/business",
              )}
              className="block"
            >
              <div className="flex items-center justify-between gap-2 py-2 transition hover:bg-muted/50">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">
                    {o.customer?.name || "Unknown customer"}{" "}
                    <span className="font-normal text-muted-foreground">
                      #{o.id?.slice(0, 6).toUpperCase()}
                    </span>
                  </div>

                  <div className="truncate text-[10px] text-muted-foreground">
                    {itemSummary(o.items) ||
                      (isService
                        ? o.service || o.mode || "Appointment"
                        : o.mode || "Order")}
                    {o.createdAt
                      ? ` · ${formatShortDate(o.createdAt)}`
                      : ""}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-[11px] font-bold">
                    {inr(o.total)}
                  </div>

                  <span className="inline-flex rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium capitalize text-muted-foreground">
                    {String(o.status || o.mode || "order").replace(
                      "_",
                      " ",
                    )}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
