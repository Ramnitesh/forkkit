import Link from "next/link";
import { Bell, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";

export default function AttentionCard({
  overview,
  attentionItems,
  hasAnyActivity,
}) {
  return (
    <Card className="mb-3 rounded-lg p-2.5 shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold">
            <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Needs your attention</span>
          </h3>

          <p className="mt-0.5 text-[10px] text-muted-foreground">
            The few things worth checking first - without opening every
            page.
          </p>
        </div>

        {overview.unreadNotifications > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            <Bell className="h-3 w-3" />
            {overview.unreadNotifications} new notification
            {overview.unreadNotifications === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {attentionItems.length === 0 ? (
        <div className="mt-2.5 flex items-center gap-2.5 rounded-lg border p-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <CheckCircle2 className="h-3.5 w-3.5" />
          </span>

          <div>
            <p className="text-xs font-semibold text-foreground">
              {hasAnyActivity ? "All caught up" : "Ready when you are"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {hasAnyActivity
                ? "No open orders, unpaid bills, stock alerts or pending requests right now."
                : "Add your first product or service, then share your storefront link to start receiving orders."}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 xl:grid-cols-4 sm:gap-2.5">
          {attentionItems.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.key}
                href={item.href}
                className="group flex min-h-[68px] items-center gap-2.5 rounded-xl border px-2.5 py-2.5 transition-colors hover:bg-muted/40 sm:min-h-[84px] sm:gap-3 sm:px-3 sm:py-3"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground sm:h-10 sm:w-10">
                  <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                </span>

                <span className="flex min-w-0 flex-1 flex-col justify-center">
                  <span className="inline-flex min-w-0 items-center text-[10px] font-medium leading-4 text-muted-foreground sm:text-[11px]">
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="mt-0.5 text-base font-bold leading-5 sm:text-lg">
                    {item.count}
                  </span>
                  <span className="mt-0.5 truncate text-[10px] leading-4 text-muted-foreground sm:text-[11px]">
                    {item.hint}
                  </span>
                </span>

                <ArrowRight className="h-3.5 w-3.5 shrink-0 self-center text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}
