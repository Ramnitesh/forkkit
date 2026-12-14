import Link from "next/link";
import { Boxes, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { stockState } from "@/components/business/dashboard/stock-state";

export default function InventoryAlerts({ inventoryAlerts, lowStock }) {
  return (
    <Card className="mb-4 rounded-xl p-4 shadow-none">
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <Boxes className="h-4 w-4 text-danger" />
            <span>Inventory alerts</span>
          </h3>

          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {inventoryAlerts?.expired > 0
              ? `${inventoryAlerts.expired} expired`
              : ""}
            {inventoryAlerts?.expired > 0 &&
            inventoryAlerts?.expiringSoon > 0
              ? " · "
              : ""}
            {inventoryAlerts?.expiringSoon > 0
              ? `${inventoryAlerts.expiringSoon} expiring in 7 days`
              : ""}
            {(inventoryAlerts?.expired > 0 ||
              inventoryAlerts?.expiringSoon > 0) &&
            inventoryAlerts?.low > 0
              ? " · "
              : ""}
            {inventoryAlerts?.low > 0
              ? `${inventoryAlerts.low} low or out of stock`
              : ""}
          </p>
        </div>

        <Link
          href="/business/inventory"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {lowStock.map((item) => {
          const state = stockState(item);

          return (
            <Link
              key={`${item.name}-${item.expiryDate || "no-expiry"}`}
              href="/business/inventory"
              className="flex items-center justify-between gap-2 rounded-lg border p-2.5 transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold">
                  {item.name}
                </div>

                <div className="text-[10px] text-muted-foreground">
                  Stock: {Number(item.stockQty || 0)}
                  {item.expiryDate
                    ? ` · Expires ${new Date(item.expiryDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                    : ""}
                </div>
              </div>

              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${state.tone}`}
              >
                {state.label}
              </span>
            </Link>
          );
        })}
      </div>
    </Card>
  );
}
