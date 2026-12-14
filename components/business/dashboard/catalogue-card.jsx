import Link from "next/link";
import { Users, ArrowRight, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/card";

export default function CatalogueCard({
  snapshotRows,
  showCustomersSnapshot,
  overview,
}) {
  return (
    <Card className="mb-3 flex flex-col rounded-2xl p-3 shadow-none sm:p-3.5">
      <h3 className="text-sm font-bold">
        Catalogue &amp; business details
      </h3>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {snapshotRows.map((row) => {
          const Icon = row.icon;

          return (
            <Link
              key={row.key}
              href={row.href}
              className="group flex min-h-[60px] items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2 transition hover:bg-muted/50 sm:min-h-[68px] sm:gap-3 sm:px-3 sm:py-2.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-background sm:h-9 sm:w-9">
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </span>

              <span className="flex min-w-0 flex-1 flex-col justify-center">
                <span className="block truncate text-[10px] font-medium leading-4 text-muted-foreground sm:text-[11px]">
                  {row.label}
                </span>
                <span className="mt-0.5 block text-[13px] font-bold leading-5 text-foreground sm:text-sm">
                  {row.value}
                </span>
              </span>

              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition group-hover:text-foreground" />
            </Link>
          );
        })}
      </div>

      {showCustomersSnapshot && (
        <div className="mt-2.5 border-t pt-2.5">
          <h4 className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Customers
          </h4>

          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <Link
              href="/business/customers"
              className="group flex items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2 transition hover:bg-muted/50"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-background">
                <Users className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-medium text-muted-foreground sm:text-[11px]">
                  Total customers
                </span>
                <span className="mt-0.5 block text-[13px] font-bold text-foreground sm:text-sm">
                  {overview.totalCustomers}
                </span>
              </span>
            </Link>

            <Link
              href="/business/customers"
              className="group flex items-center gap-2.5 rounded-xl border bg-card px-2.5 py-2 transition hover:bg-muted/50"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:bg-background">
                <UserPlus className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-medium text-muted-foreground sm:text-[11px]">
                  New customers
                </span>
                <span className="mt-0.5 block text-[13px] font-bold text-foreground sm:text-sm">
                  {overview.newCustomers}
                </span>
              </span>
            </Link>
          </div>
        </div>
      )}
    </Card>
  );
}
