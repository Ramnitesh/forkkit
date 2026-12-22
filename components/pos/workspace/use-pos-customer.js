"use client";

import { useRef, useState, useCallback } from "react";
import { apiJson, lookupMembership } from "@/lib/pos/api";

/* The bill's customer, with their wallet and membership. */
export function usePosCustomer({ setCustomer, setMembership, setMemberships, setWalletInfo, setPaymentMode }) {
  const customerRequest = useRef(0);

  /*
   * `modules` lives in state for rendering, but `selectCustomer` is called
   * from the bootstrap effect before that state has flushed (the effect runs
   * on the render whose closure still holds the previous - often empty -
   * modules). Reading the list through a ref lets the effect publish the
   * modules it just received and the lookup see them immediately.
   */
  const modulesRef = useRef([]);

  const [accountsLoading, setAccountsLoading] = useState(false);

  /* Picking a customer loads nothing: the payment screen asks when it opens. */
  const selectCustomer = useCallback((nextCustomer) => {
    customerRequest.current += 1;

    setCustomer(nextCustomer);
    setMembership(null);
    setWalletInfo(null);
    setAccountsLoading(false);
  }, []);

  /* Wallet and memberships, fresh each time a bill is about to be collected. */
  const loadAccounts = useCallback(async (customerId) => {
    if (!customerId) return;

    const requestId = customerRequest.current;
    const current = () => requestId === customerRequest.current;

    setAccountsLoading(true);

    const wallet = apiJson(`/api/business/customers/${customerId}/wallet`)
      .then((data) => {
        if (!current()) return;
        const info = data.wallet || data;
        setWalletInfo(info);
        // The customer's outstanding, fresh: the next bill collects it too.
        setCustomer((previous) =>
          previous && previous.id === customerId
            ? {
                ...previous,
                outstandingAmount: Number(info.outstandingAmount || 0),
                visitsCount: Number(info.visitsCount || 0),
              }
            : previous,
        );
      })
      .catch(() => {});

    const membership = modulesRef.current.includes("membership")
      ? lookupMembership(customerId).then((result) => current() && setMemberships(result?.memberships || []))
      : null;

    await Promise.all([wallet, membership]);

    if (current()) setAccountsLoading(false);
  }, []);

  const clearCustomer = useCallback(() => {
    customerRequest.current += 1;
    setCustomer(null);
    setMembership(null);
    setWalletInfo(null);
    setPaymentMode("cash");
  }, []);

  return { customerRequest, modulesRef, selectCustomer, clearCustomer, loadAccounts, accountsLoading };
}
