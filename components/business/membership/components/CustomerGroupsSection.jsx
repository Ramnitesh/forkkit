"use client";

import { FolderOpen, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import StatusBadge from "@/components/common/status-badge";

import { inr } from "../utils";

const plural = (count) => `${count} customer${count === 1 ? "" : "s"}`;

const funding = (group) =>
  group.isShared ? `${inr(group.funded)} / ${inr(group.planPrice || group.funded)}` : "-";

const columns = [
  {
    key: "name",
    header: "Group",
    cell: (group) => (
      <span className="flex items-center gap-2">
        <span className="truncate text-sm font-semibold text-foreground">{group.name}</span>
        {group.isShared && <StatusBadge tone="info">Shared</StatusBadge>}
      </span>
    ),
  },
  { key: "members", header: "Customers", cell: (group) => <span className="text-sm">{group.memberCount || 0}</span> },
  { key: "plan", header: "Plan", cell: (group) => <span className="text-sm text-muted-foreground">{group.planName || "-"}</span> },
  {
    key: "funded",
    header: "Funded",
    className: "text-right",
    cell: (group) => <span className="text-sm tabular-nums">{funding(group)}</span>,
  },
];

export default function CustomerGroupsSection({ groups = [], onDeleteGroup, onNewGroup }) {
  const { pageRows, pagination } = useClientPagination(groups);

  return (
    <section className="mb-8 border-t pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-foreground">Customer groups</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Organize members and manage shared plans.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onNewGroup}>
          <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
          New group
        </Button>
      </div>
      <DataList
        columns={columns}
        rows={pageRows}
        pagination={pagination}
        itemLabel="groups"
        empty={{ icon: FolderOpen, title: "No customer groups yet." }}
        rowActions={(group) => [
          { label: "Delete group", icon: Trash2, onSelect: () => onDeleteGroup?.(group.id), destructive: true },
        ]}
        renderCard={(group) => (
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-sm font-semibold text-foreground">{group.name}</p>
              {group.isShared && <StatusBadge tone="info">Shared</StatusBadge>}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {plural(group.memberCount || 0)}
              {group.planName ? ` · ${group.planName}` : ""}
              {group.isShared ? ` · funded ${funding(group)}` : ""}
            </p>
          </div>
        )}
      />
    </section>
  );
}
