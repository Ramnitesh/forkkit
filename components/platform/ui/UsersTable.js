"use client";

import { Pencil, Users } from "lucide-react";

import RoleBadge from "./RoleBadge";
import DataList from "@/components/common/data-list";
import { Button } from "@/components/ui/button";
import StoreSlugLink from "@/components/ui/store-slug-link";

function columnsFor(onEdit) {
  return [
    {
      key: "user",
      header: "User",
      cell: (user) => (
        <>
          <div className="font-medium text-foreground">{user.name || user.ownerName || "Unnamed"}</div>
          {user.phone && <div className="mt-1 text-xs text-muted-foreground">{user.phone}</div>}
        </>
      ),
    },
    {
      key: "store",
      header: "Store",
      cell: (user) =>
        user.tenantName ? (
          <>
            <div className="text-foreground">{user.tenantName}</div>
            <div className="mt-1 text-xs text-muted-foreground">
              <StoreSlugLink slug={user.tenantSlug} />
            </div>
          </>
        ) : (
          <span className="text-muted-foreground">Platform</span>
        ),
    },
    { key: "role", header: "Role", cell: (user) => <RoleBadge role={user.role} /> },
    {
      key: "action",
      header: "Action",
      className: "text-right",
      cell: (user) => (
        <Button type="button" variant="secondary" size="sm" onClick={() => onEdit?.(user)}>
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
      ),
    },
  ];
}

export default function UsersTable({ users, onEdit, loading, pagination, searching }) {
  return (
    <DataList
      columns={columnsFor(onEdit)}
      rows={users}
      rowActions={(user) => [{ label: "Edit", icon: Pencil, onSelect: () => onEdit?.(user) }]}
      loading={loading}
      pagination={pagination}
      itemLabel="users"
      empty={{ icon: Users, title: "No users found", description: searching ? "Try a different search." : undefined }}
    />
  );
}
