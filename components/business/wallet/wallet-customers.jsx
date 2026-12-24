"use client";

/* Every customer's wallet: search, filter, sort, and adjust. */

import { useEffect, useMemo, useState } from "react";
import { Crown, SlidersHorizontal, Users } from "lucide-react";
import DataList from "@/components/common/data-list";
import FilterPanel from "@/components/common/filter-panel";
import SearchInput from "@/components/common/search-input";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import { normalizePhone } from "@/lib/core/phone";
import { authHeaders, inr, LOW_BALANCE } from "./wallet-format";

const SORTS = {
  "": () => 0,
  balance: (a, b) => Number(b.walletBalance || 0) - Number(a.walletBalance || 0),
  spend: (a, b) => Number(b.lifetimeSpend || 0) - Number(a.lifetimeSpend || 0),
  points: (a, b) => Number(b.points || 0) - Number(a.points || 0),
};

export function WalletCustomers({ customers, onAdjust }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("");

  /* The page loads only the first 200 customers; a search asks the server so any customer is found. */
  const [found, setFound] = useState(null);
  const term = search.trim();

  useEffect(() => {
    if (!term) {
      setFound(null);
      return undefined;
    }

    let stale = false;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/business/wallet?q=${encodeURIComponent(term)}`, { headers: authHeaders() });
        const payload = await res.json();

        if (res.ok && !stale) setFound(payload.customers || []);
      } catch {
        if (!stale) setFound(null);
      }
    }, 250);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [term, customers]);

  const rows = useMemo(() => {
    const q = term.toLowerCase();

    return (term && found ? found : customers)
      .filter((c) => {
        const balance = Number(c.walletBalance || 0);

        if (filter === "balance" && balance <= 0) return false;
        if (filter === "low" && !(balance > 0 && balance <= LOW_BALANCE)) return false;
        if (filter === "empty" && balance > 0) return false;
        if (!q) return true;

        return String(c.name || "").toLowerCase().includes(q) || String(c.phone || "").includes(q);
      })
      .sort(SORTS[sort]);
  }, [customers, found, term, filter, sort]);

  const { pageRows, pagination } = useClientPagination(rows, `${search}|${filter}|${sort}`);

  const columns = [
    {
      key: "customer",
      header: "Customer",
      cell: (c) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <ProfileCircle name={c.name} phone={c.phone} className="h-9 w-9 text-xs" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
              {c.name || "Unnamed"}
              {c.tierName && (
                <StatusBadge tone="warning">
                  <Crown className="h-3 w-3" />
                  {c.tierName}
                </StatusBadge>
              )}
            </div>
            <div className="text-xs text-muted-foreground">{normalizePhone(c.phone)}</div>
          </div>
        </div>
      ),
    },
    { key: "wallet", header: "Wallet balance", className: "text-right", cell: (c) => <span className="font-semibold tabular-nums">{inr(c.walletBalance)}</span> },
    { key: "points", header: "Points", className: "text-right", cell: (c) => <span className="tabular-nums">{c.points || 0}</span> },
    { key: "spend", header: "Lifetime spend", className: "text-right", cell: (c) => <span className="tabular-nums">{inr(c.lifetimeSpend)}</span> },
    { key: "actions", header: "Actions", className: "text-right" },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name or phone" label="Search customers" />

        <FilterPanel
          onClear={() => {
            setFilter("");
            setSort("");
          }}
          filters={[
            {
              id: "wallet",
              label: "Wallet",
              value: filter,
              onChange: setFilter,
              options: [
                ["", "All wallets"],
                ["balance", "Has balance"],
                ["low", `Low (≤ ${inr(LOW_BALANCE)})`],
                ["empty", "Empty"],
              ],
            },
            {
              id: "sort",
              label: "Sort by",
              value: sort,
              onChange: setSort,
              options: [
                ["", "Newest"],
                ["balance", "Wallet balance"],
                ["spend", "Lifetime spend"],
                ["points", "Points"],
              ],
            },
          ]}
        />
      </div>

      <DataList
        columns={columns}
        rows={pageRows}
        rowActions={(c) => [{ label: "Adjust", icon: SlidersHorizontal, onSelect: () => onAdjust(c) }]}
        pagination={pagination}
        itemLabel="customers"
        empty={{
          icon: Users,
          title: search || filter ? "No matching customers" : "No customers yet",
          description: "Customers appear here after logging in from your storefront.",
        }}
      />
    </div>
  );
}
