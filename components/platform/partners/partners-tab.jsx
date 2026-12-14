"use client";

/* Search, add and manage partner accounts. */

import { Plus, Users, Check, X, Ban, RotateCcw } from "lucide-react";

import DataList from "@/components/common/data-list";
import FormField from "@/components/common/form-field";
import SearchInput from "@/components/common/search-input";
import SelectField from "@/components/common/select-field";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Pill } from "./pills";

const STATUS_OPTIONS = [
  ["all", "All statuses"],
  ["pending_approval", "Pending approval"],
  ["active", "Active"],
  ["suspended", "Suspended"],
  ["rejected", "Rejected"],
];

function columnsFor({ approve, reject, changeStatus }) {
  return [
    { key: "name", header: "Name", cell: (account) => <span className="font-medium text-foreground">{account.name || "-"}</span> },
    { key: "role", header: "Role", cell: (account) => <span className="capitalize">{account.accountType}</span> },
    { key: "phone", header: "Phone", cell: (account) => account.phone },
    { key: "code", header: "Code", cell: (account) => <span className="font-mono text-xs">{account.referralCode}</span> },
    { key: "store", header: "Store", cell: (account) => account.linkedTenantName || "-" },
    { key: "status", header: "Status", cell: (account) => <Pill status={account.status} /> },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (account) => (
        <div className="flex flex-wrap justify-end gap-2">
          {account.status === "pending_approval" ? (
            <>
              <Button type="button" size="sm" onClick={() => approve(account)}>Approve</Button>
              <Button type="button" size="sm" variant="outline" className="text-danger" onClick={() => reject(account)}>Reject</Button>
            </>
          ) : account.status === "active" ? (
            <Button type="button" size="sm" variant="outline" className="text-danger" onClick={() => changeStatus(account, "suspended")}>Suspend</Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => changeStatus(account, "active")}>Reactivate</Button>
          )}
        </div>
      ),
    },
  ];
}

function actionsFor(account, { approve, reject, changeStatus }) {
  if (account.status === "pending_approval") {
    return [
      { label: "Approve", icon: Check, onSelect: () => approve(account) },
      { label: "Reject", icon: X, onSelect: () => reject(account), destructive: true },
    ];
  }
  if (account.status === "active") {
    return [{ label: "Suspend", icon: Ban, onSelect: () => changeStatus(account, "suspended"), destructive: true }];
  }
  return [{ label: "Reactivate", icon: RotateCcw, onSelect: () => changeStatus(account, "active") }];
}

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
  const { pageRows, pagination } = useClientPagination(filteredAccounts, `${search}|${statusFilter}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, code" label="Search partners" className="min-w-[12rem] max-w-sm" />
        <SelectField ariaLabel="Partner status" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} className="w-48" />
        <Button type="button" className="ml-auto h-11" onClick={() => setShowNewPartner((open) => !open)}>
          <Plus className="h-4 w-4" /> Add partner
        </Button>
      </div>

      {showNewPartner && (
        <Card className="space-y-3 p-4 shadow-none">
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_2fr_auto]">
            <FormField label="Name" htmlFor="partner-name">
              <Input id="partner-name" value={newPartner.name} onChange={(e) => setNewPartner((p) => ({ ...p, name: e.target.value }))} />
            </FormField>
            <FormField label="Phone" htmlFor="partner-phone">
              <PhoneInput id="partner-phone" value={newPartner.phone} onChange={(phone) => setNewPartner((p) => ({ ...p, phone }))} />
            </FormField>
            <Button type="button" onClick={createPartner}>Create</Button>
          </div>

          <p className="text-xs text-muted-foreground">
            A store owner can be added with the same phone they sign into their store with. Store and partner logins are
            separate identities, so the number works on both portals and the pair is linked automatically.
          </p>
        </Card>
      )}

      <DataList
        columns={columnsFor({ approve, reject, changeStatus })}
        rows={pageRows}
        rowActions={(account) => actionsFor(account, { approve, reject, changeStatus })}
        loading={!overview}
        pagination={pagination}
        itemLabel="partners"
        empty={{ icon: Users, title: "No partners match" }}
      />
    </div>
  );
}
