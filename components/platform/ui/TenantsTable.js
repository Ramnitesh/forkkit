"use client";

import { Eye, MapPin, MessageCircle, Phone, Store } from "lucide-react";

import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { getGoogleMapsUrl } from "@/lib/business/navigation";
import { getTemplateLabel } from "@/lib/storefront/templates";
import { getBusinessTypeLabel, getIndustryLabel } from "@/lib/business/industry-setup";

/* The business type of a store - the free-text "Other" type, the industry
 * label, or the storefront layout for stores created before the industry
 * column existed. */
function businessTypeLabel(tenant) {
  return getBusinessTypeLabel(
    tenant?.industry,
    tenant?.industrySetup,
    getTemplateLabel(tenant?.template),
  );
}

/*
 * The small line under the type chip. For the free-text "Other" industry it
 * names the industry ("Other") so the custom business type and the industry
 * it belongs to are both visible; otherwise it keeps showing the storefront
 * layout.
 */
function typeSecondaryLabel(tenant) {
  if (!tenant?.industry) return null;

  const industryLabel = getIndustryLabel(tenant.industry, null);

  return industryLabel && industryLabel !== businessTypeLabel(tenant)
    ? industryLabel
    : getTemplateLabel(tenant.template);
}

function createdDateLabel(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function createdRelativeLabel(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  const days = Math.floor((Date.now() - date.getTime()) / 86400000);

  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;

  const months = Math.floor(days / 30);

  if (months < 12) return `${months} month${months > 1 ? "s" : ""} ago`;

  const years = Math.floor(days / 365);

  return `${years} year${years > 1 ? "s" : ""} ago`;
}

function isRecentlyCreated(value) {
  if (!value) return false;

  const time = new Date(value).getTime();

  return Number.isFinite(time) && Date.now() - time <= 7 * 86400000;
}

const STATUS_TONES = {
  active: "success",
  suspended: "danger",
  expired: "danger",
  cancelled: "danger",
  pending: "warning",
};

function columnsFor(onView) {
  return [
    {
      key: "store",
      header: "Store",
      cell: (tenant) => (
        <>
          <div className="font-medium text-foreground">{tenant.name || "Unnamed Store"}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            <StoreSlugLink slug={tenant.slug} />
          </div>
        </>
      ),
    },
    {
      key: "location",
      header: "Location",
      cell: (tenant) =>
        tenant.address ? (
          <a
            href={getGoogleMapsUrl(tenant.name, tenant.address)}
            target="_blank"
            rel="noopener noreferrer"
            title={tenant.address}
            className="flex items-start gap-1.5 text-xs text-muted-foreground hover:text-primary"
          >
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="line-clamp-2 max-w-[16rem] break-words">{tenant.address}</span>
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">-</span>
        ),
    },
    {
      key: "type",
      header: "Type",
      cell: (tenant) => (
        <>
          <StatusBadge>{businessTypeLabel(tenant)}</StatusBadge>
          {tenant.industry && <div className="mt-1 text-xs text-muted-foreground">{typeSecondaryLabel(tenant)}</div>}
        </>
      ),
    },
    {
      key: "created",
      header: "Created",
      cell: (tenant) => (
        <>
          <div>{createdDateLabel(tenant.createdAt)}</div>
          {createdRelativeLabel(tenant.createdAt) && (
            <div
              className={`mt-1 text-xs ${
                isRecentlyCreated(tenant.createdAt) ? "font-medium text-success" : "text-muted-foreground"
              }`}
            >
              {isRecentlyCreated(tenant.createdAt) && "New · "}
              {createdRelativeLabel(tenant.createdAt)}
            </div>
          )}
        </>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (tenant) => (
        <>
          {tenant.whatsappNumber && (
            <div className="mt-1 flex items-center gap-1 text-xs text-success">
              <MessageCircle className="h-3 w-3" />
              {tenant.whatsappNumber}
            </div>
          )}
          {tenant.phone && (
            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Phone className="h-3 w-3" />
              {tenant.phone}
            </div>
          )}
        </>
      ),
    },
    {
      key: "features",
      header: "Paid Features",
      cell: (tenant) => (
        <StatusBadge tone={tenant.activePaidFeatureCount > 0 ? "primary" : "neutral"}>
          {tenant.activePaidFeatureCount || 0}
        </StatusBadge>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (tenant) => {
        const status = tenant.status || "active";
        return (
          <StatusBadge tone={STATUS_TONES[status.toLowerCase()]} className="capitalize">
            {status}
          </StatusBadge>
        );
      },
    },
    {
      key: "action",
      header: "Action",
      className: "text-right",
      cell: (tenant) => (
        <Button type="button" variant="ghost" size="sm" onClick={() => onView(tenant)}>
          <Eye className="h-4 w-4" />
          View
        </Button>
      ),
    },
  ];
}

export default function TenantsTable({ tenants, onView, loading, pagination, searching }) {
  return (
    <DataList
      columns={columnsFor(onView)}
      rows={tenants}
      rowActions={(tenant) => [{ label: "View", icon: Eye, onSelect: () => onView(tenant) }]}
      loading={loading}
      pagination={pagination}
      itemLabel="stores"
      empty={{
        icon: Store,
        title: "No stores found",
        description: searching ? "Try a different search." : undefined,
      }}
    />
  );
}
