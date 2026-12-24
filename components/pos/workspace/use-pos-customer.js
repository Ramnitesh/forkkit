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

  /* The customer whose payment source has been picked for them already: it is chosen once, so a cashier's own pick stays. */
  const autoPickedFor = useRef(null);

  /* Picking a customer loads nothing: the payment screen asks when it opens. */
  const selectCustomer = useCallback((nextCustomer) => {
    customerRequest.current += 1;
    autoPickedFor.current = null;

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
    const found = { wallet: 0, membership: false };

    /* Membership first, then wallet; otherwise the register's own default stays. */
    const pickSource = () => {
      if (!current() || autoPickedFor.current === customerId) return;

      autoPickedFor.current = customerId;

      if (found.membership) setPaymentMode("membership");
      else if (found.wallet > 0) setPaymentMode("wallet");
    };

    setAccountsLoading(true);

    const wallet = apiJson(`/api/business/customers/${customerId}/wallet`)
      .then((data) => {
        if (!current()) return;
        const info = data.wallet || data;
        setWalletInfo(info);
        found.wallet = Number(info.balance || 0);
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
      ? lookupMembership(customerId).then((result) => {
          if (!current()) return;
          const list = result?.memberships || [];
          setMemberships(list);
          found.membership = list.some((plan) => Number(plan.remaining) > 0);
        })
      : null;

    await Promise.all([wallet, membership]);
    pickSource();

    if (current()) setAccountsLoading(false);
  }, []);

  const clearCustomer = useCallback(() => {
    customerRequest.current += 1;
    autoPickedFor.current = null;
    setCustomer(null);
    setMembership(null);
    setWalletInfo(null);
    setPaymentMode("cash");
  }, []);

  /* The customer was edited or topped up from the register: show the change and re-read their accounts. */
  const customerChanged = useCallback(
    (customerId, patch = {}, { repick = false } = {}) => {
      if (repick) autoPickedFor.current = null;
      setCustomer((previous) => (previous && previous.id === customerId ? { ...previous, ...patch } : previous));
      loadAccounts(customerId);
    },
    [loadAccounts],
  );

  return { customerRequest, modulesRef, selectCustomer, clearCustomer, customerChanged, loadAccounts, accountsLoading };
}
