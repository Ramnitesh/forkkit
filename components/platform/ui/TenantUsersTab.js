"use client";

import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import RoleBadge from "./RoleBadge";

export default function TenantUsersTab({ users = [] }) {
  const { pageRows, pagination } = useClientPagination(users, String(users.length));

  const columns = [
    {
      key: "user",
      header: "User",
      cell: (user) => (
        <div className="font-medium text-foreground">{user.name || user.ownerName || "Unnamed"}</div>
      ),
    },
    {
      key: "email",
      header: "Email",
      cell: (user) => <span className="text-muted-foreground break-all">{user.email || "-"}</span>,
    },
    {
      key: "phone",
      header: "Phone",
      cell: (user) => <span className="text-muted-foreground">{user.phone || "-"}</span>,
    },
    {
      key: "role",
      header: "Role",
      className: "text-right",
      cell: (user) => <RoleBadge role={user.role} />,
    },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      pagination={pagination}
      itemLabel="users"
      empty={{ title: "No users found", description: "This store has no users yet." }}
    />
  );
}
