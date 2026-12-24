"use client";

/*
 * "+ Wallet": choose which customer to top up. The search asks the customer list (name, phone or email) so a
 * store with thousands of customers finds the right one; if that list is not open to this member it falls back
 * to the customers the wallet screen already loaded.
 */

import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import SearchInput from "@/components/common/search-input";
import EmptyState from "@/components/common/empty-state";
import Modal from "@/components/ui/modal";
import { authHeaders, inr } from "./wallet-format";

const SHOWN = 8;

const matches = (customer, query) =>
  [customer.name, customer.phone, customer.email].some((field) => String(field || "").toLowerCase().includes(query));

export function PickCustomerModal({ loaded, onPick, onClose }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = query.trim();
    let stale = false;
    setBusy(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/business/customers?q=${encodeURIComponent(q)}&page=1&limit=${SHOWN}`, { headers: authHeaders() });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "Search failed");
        if (!stale) setFound(payload.customers || []);
      } catch {
        if (!stale) setFound(loaded.filter((c) => matches(c, q.toLowerCase())).slice(0, SHOWN));
      } finally {
        if (!stale) setBusy(false);
      }
    }, 250);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, loaded]);

  return (
    <Modal title="Add to wallet" description="Choose the customer to top up." maxWidth="max-w-md" onClose={onClose} footer={<span />}>
      <div className="space-y-3">
        <SearchInput value={query} onChange={setQuery} label="Search customers" placeholder="Search name, phone or email" busy={busy} />

        {found && found.length === 0 ? (
          <EmptyState icon={UserRound} title="No customers found" />
        ) : (
          <ul className="space-y-1.5">
            {(found || []).map((customer) => (
              <li key={customer.id}>
                <button
                  type="button"
                  onClick={() => onPick(customer)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 text-left transition hover:bg-muted"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">{customer.name || "Customer"}</span>
                    <span className="block text-xs text-muted-foreground">{customer.phone}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted-foreground">
                    Wallet
                    <b className="block text-sm tabular-nums text-foreground">{inr(customer.walletBalance)}</b>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
