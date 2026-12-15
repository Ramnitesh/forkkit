import { Armchair, Link2, Pencil, Power, QrCode, Trash2 } from "lucide-react";
import StatusBadge from "@/components/common/status-badge";
import { TYPE_ICONS } from "./resource-form";

/* The resource list: its columns, its phone row and what can be done to one. */

export function resourceActions(resource, { openEdit, copyLink, showQr, toggleActive, deleteResource }) {
  return [
    { label: "Edit", icon: Pencil, onSelect: () => openEdit(resource) },
    /* The storefront ignores a disabled resource, so it gets no link. */
    resource.isActive && { label: "Copy booking link", icon: Link2, onSelect: () => copyLink(resource) },
    resource.isActive && { label: "QR code", icon: QrCode, onSelect: () => showQr(resource) },
    { label: resource.isActive ? "Disable" : "Enable", icon: Power, onSelect: () => toggleActive(resource) },
    { label: "Delete", icon: Trash2, onSelect: () => deleteResource(resource), destructive: true },
  ].filter(Boolean);
}

const capacityText = (resource) =>
  `${resource.capacity} seat${resource.capacity !== 1 ? "s" : ""} · qty ${resource.stockQty ?? 1}`;

const priceText = (resource) =>
  Number(resource.price) > 0 ? `₹${Number(resource.price).toLocaleString("en-IN")}/night` : "";

const bookingsText = (resource) =>
  `${resource.bookingsToday} booking${resource.bookingsToday !== 1 ? "s" : ""} today`;

function Identity({ resource }) {
  const Icon = TYPE_ICONS[resource.type] || Armchair;
  const amenities = Array.isArray(resource.amenities) ? resource.amenities : [];

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${resource.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-bold text-foreground">{resource.name}</span>
          {resource.zone && <StatusBadge>{resource.zone}</StatusBadge>}
        </div>
        {amenities.length > 0 && (
          <div className="mt-0.5 line-clamp-1 max-w-xs text-xs text-muted-foreground">
            {amenities.slice(0, 3).join(", ")}
            {amenities.length > 3 ? ` +${amenities.length - 3} more` : ""}
          </div>
        )}
      </div>
    </div>
  );
}

function Status({ resource }) {
  return (
    <StatusBadge tone={resource.isActive ? "success" : "neutral"}>
      {resource.isActive ? "Active" : "Disabled"}
    </StatusBadge>
  );
}

export const RESOURCE_COLUMNS = [
  { key: "resource", header: "Resource", cell: (resource) => <Identity resource={resource} /> },
  {
    key: "details",
    header: "Details",
    cell: (resource) => (
      <div className="text-xs text-muted-foreground">
        <div className="capitalize text-foreground">{resource.type}</div>
        <div>{[capacityText(resource), priceText(resource)].filter(Boolean).join(" · ")}</div>
      </div>
    ),
  },
  {
    key: "today",
    header: "Today",
    cell: (resource) => <span className="text-xs text-muted-foreground">{bookingsText(resource)}</span>,
  },
  { key: "status", header: "Status", cell: (resource) => <Status resource={resource} /> },
  { key: "actions", header: "Actions", className: "text-right" },
];

export function ResourceCard({ resource }) {
  return (
    <div className="space-y-1">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Identity resource={resource} />
        </div>
        <div className="shrink-0">
          <Status resource={resource} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 pl-[2.875rem] text-xs text-muted-foreground">
        <span className="min-w-0 capitalize">{[resource.type, capacityText(resource)].filter(Boolean).join(" · ")}</span>
        <span className="shrink-0 text-right">{[priceText(resource), bookingsText(resource)].filter(Boolean).join(" · ")}</span>
      </div>
    </div>
  );
}
