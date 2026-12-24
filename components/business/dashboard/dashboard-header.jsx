import Link from "next/link";
import {
  Users,
  Share2,
  ExternalLink,
  Star,
  CalendarDays,
  Clock,
  Boxes,
  PackagePlus,
  CalendarPlus,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toDisplayName } from "@/lib/core/display-name";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { inr, formatShortDate } from "@/components/business/dashboard/format";

export default function DashboardHeader({
  todayLabel,
  tenant,
  businessStatusLabel,
  overview,
  greeting,
  firstName,
  dashboardLoading,
  labels,
  storefrontUrl,
  storefrontLinkLabel,
  openStorefront,
  isService,
  can,
  canViewOrders,
  canViewCustomers,
  canViewInventory,
  setShowStorefrontQR,
  setShowGoogleReview,
  /* Staff get the greeting and the way to start work, not the business's sharing and catalogue tools. */
  isStaff = false,
}) {
  return (
    <Card className="mb-3 p-3 shadow-none">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              {todayLabel}
            </span>

            {tenant && (
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {businessStatusLabel}
              </span>
            )}

            {!isStaff && overview.lastOrderAt && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Last order {formatShortDate(overview.lastOrderAt)}
              </span>
            )}
          </div>

          <h1 className="mt-1 text-base font-bold tracking-tight text-foreground sm:text-lg">
            {greeting}
            {firstName ? `, ${firstName}` : ""}
          </h1>

          {!isStaff && (
          <p className="mt-0.5 max-w-2xl text-[10px] leading-snug text-muted-foreground">
            {dashboardLoading ? (
              "Loading your business numbers..."
            ) : (
              <>
                {tenant?.name ? `${toDisplayName(tenant.name)} · ` : ""}
                {overview.openOrders > 0
                  ? `${overview.openOrders} ${labels.openRecords.toLowerCase()} need attention`
                  : "Everything is up to date"}
                {overview.unpaidOrders > 0
                  ? ` · ${inr(overview.unpaidAmount)} pending`
                  : ""}
              </>
            )}
          </p>
          )}

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {!isStaff && tenant && storefrontUrl && (
              <Button
                variant="primary"
                size="sm"
                className="order-first w-full sm:w-auto"
                onClick={openStorefront}
                aria-label={`Open ${storefrontLinkLabel}`}
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{storefrontLinkLabel}</span>
              </Button>
            )}

            {!isStaff && canViewOrders && (
              <Link
                href={withReturnTo("/business/orders?view=pos", "/business")}
                className="flex-1 sm:flex-none"
              >
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full sm:w-auto"
                >
                  <CalendarPlus className="mr-1.5 h-3.5 w-3.5" />
                  New {isService ? "appointment" : "order"}
                </Button>
              </Link>
            )}

            {!isStaff && can("products") && (
              <Link href="/business/products" className="flex-1 sm:flex-none">
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full sm:w-auto"
                >
                  <PackagePlus className="mr-1.5 h-3.5 w-3.5" />
                  {labels.addFirst}
                </Button>
              </Link>
            )}

            {canViewCustomers && (
              <Link href="/business/customers" className="hidden sm:block">
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full sm:w-auto"
                >
                  <Users className="mr-1.5 h-3.5 w-3.5" />
                  Customers
                </Button>
              </Link>
            )}

            {canViewInventory && (
              <Link href="/business/inventory" className="hidden sm:block">
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full sm:w-auto"
                >
                  <Boxes className="mr-1.5 h-3.5 w-3.5" />
                  Inventory
                </Button>
              </Link>
            )}
          </div>
        </div>

        {!isStaff && (
        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap lg:max-w-[320px] lg:justify-end">
          {tenant && (
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setShowStorefrontQR(true)}
            >
              <Share2 className="mr-1.5 h-3.5 w-3.5" />
              Share QR
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => setShowGoogleReview(true)}
          >
            <Star className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
            Google reviews
          </Button>
        </div>
        )}
      </div>
    </Card>
  );
}
