"use client";

/* Search, add and manage partner accounts. */

import { Plus, Search } from "lucide-react";
import LoadingState from "@/components/platform/ui/LoadingState";
import { PhoneInput } from "@/components/ui/phone-input";
import { ACCOUNT_STATUS_STYLES, Pill } from "./pills";

export function PartnersTab({
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  showNewPartner,
  setShowNewPartner,
  newPartner,
  setNewPartner,
  createPartner,
  overview,
  filteredAccounts,
  approve,
  reject,
  changeStatus,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, code"
            className="rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="pending_approval">Pending approval</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="rejected">Rejected</option>
        </select>

        <button
          onClick={() => setShowNewPartner((open) => !open)}
          className="ml-auto inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Add partner
        </button>
      </div>

      {showNewPartner ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              placeholder="Name"
              value={newPartner.name}
              onChange={(e) =>
                setNewPartner((p) => ({ ...p, name: e.target.value }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <PhoneInput
              value={newPartner.phone}
              onChange={(phone) =>
                setNewPartner((p) => ({ ...p, phone }))
              }
            />
            {/* Email input removed */}
            <button
              onClick={createPartner}
              className="rounded-lg px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Create
            </button>
          </div>

          <p className="text-xs text-slate-500">
            A store owner can be added with the same phone they sign into
            their store with. Store and partner logins are separate
            identities, so the number works on both portals and the pair
            is linked automatically.
          </p>
        </div>
      ) : null}

      {!overview ? (
        <LoadingState />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Store</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredAccounts.map((account) => (
                <tr
                  key={account.id}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {account.name || "-"}
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-600">
                    {account.accountType}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {account.phone}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {account.referralCode}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {account.linkedTenantName || (
                      <span className="text-slate-300">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Pill
                      status={account.status}
                      styles={ACCOUNT_STATUS_STYLES}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2 text-xs">
                      {account.status === "pending_approval" ? (
                        <>
                          <button
                            onClick={() => approve(account)}
                            className="rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => reject(account)}
                            className="rounded-md bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200"
                          >
                            Reject
                          </button>
                        </>
                      ) : account.status === "active" ? (
                        <button
                          onClick={() =>
                            changeStatus(account, "suspended")
                          }
                          className="rounded-md bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200"
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          onClick={() => changeStatus(account, "active")}
                          className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {filteredAccounts.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    No partners match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
