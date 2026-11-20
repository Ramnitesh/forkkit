"use client";

import { MoreVertical } from "lucide-react";

import RoleBadge from "./RoleBadge";
import EmptyState from "./EmptyState";
import StoreSlugLink from "@/components/ui/store-slug-link";

export default function UsersTable({ users }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left px-5 py-4 font-semibold">User</th>

              <th className="text-left px-5 py-4 font-semibold">Store</th>

              <th className="text-left px-5 py-4 font-semibold">Role</th>

              <th className="text-right px-5 py-4 font-semibold">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {users.map((user) => (
              <tr key={user.id} className="hover:bg-slate-50">
                <td className="px-5 py-4">
                  <div className="font-medium text-slate-900">
                    {user.name || user.ownerName || "Unnamed"}
                  </div>

                  <div className="text-xs text-slate-400">
                    {user.email || "-"}
                  </div>

                  {user.phone && (
                    <div className="text-xs text-slate-400 mt-1">
                      {user.phone}
                    </div>
                  )}
                </td>

                <td className="px-5 py-4">
                  {user.tenantName ? (
                    <>
                      <div className="text-slate-900">{user.tenantName}</div>

                      <div className="text-xs text-slate-400 mt-1">
                        <StoreSlugLink slug={user.tenantSlug} />
                      </div>
                    </>
                  ) : (
                    <span className="text-slate-400">Platform</span>
                  )}
                </td>

                <td className="px-5 py-4">
                  <RoleBadge role={user.role} />
                </td>

                <td className="px-5 py-4 text-right">
                  <button
                    type="button"
                    className="p-2 rounded-lg border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    aria-label="User actions"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!users.length && <EmptyState text="No users found." />}
    </div>
  );
}
