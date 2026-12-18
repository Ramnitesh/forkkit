"use client";

import { BackLink } from "@/components/common/back-link";
import StatusBadge from "@/components/common/status-badge";

import TenantActivityFeed from "@/components/platform/ui/TenantActivityFeed";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { templateLabel } from "@/components/platform/analytics/constants";

export default function TenantDetail({
  setSelectedTenant,
  selectedTenant,
  dateFrom,
  dateTo,
}) {
  return (
    <>
      <BackLink onClick={() => setSelectedTenant(null)} className="[&+*]:!mt-0">Stores</BackLink>

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground">
              {selectedTenant.name || "Unnamed store"}
            </h3>

            <p className="text-sm text-muted-foreground">
              <StoreSlugLink slug={selectedTenant.slug} />
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              What {selectedTenant.name || "this tenant"} is doing in
              their dashboard - which features they explore and when
              they sign in.
            </p>
          </div>

          <StatusBadge>{templateLabel(selectedTenant.template)}</StatusBadge>
        </div>

        <TenantActivityFeed
          tenantId={selectedTenant.id}
          from={dateFrom}
          to={dateTo}
        />
      </div>
    </>
  );
}
