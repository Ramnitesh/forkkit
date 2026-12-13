"use client";

import { useRef, useCallback } from "react";
import { lookupMembership } from "@/lib/pos/api";

/* The bill's customer, with their wallet and membership. */
export function usePosCustomer({ setCustomer, setMembership, setWalletInfo, setPaymentMode }) {
  const customerRequest = useRef(0);

  /*
   * `modules` lives in state for rendering, but `selectCustomer` is called
   * from the bootstrap effect before that state has flushed (the effect runs
   * on the render whose closure still holds the previous - often empty -
   * modules). Reading the list through a ref lets the effect publish the
   * modules it just received and the lookup see them immediately.
   */
  const modulesRef = useRef([]);

  const selectCustomer = useCallback(async (nextCustomer) => {
    const requestId = customerRequest.current + 1;
    customerRequest.current = requestId;

    setCustomer(nextCustomer);
    setMembership(null);
    setWalletInfo(null);

    if (nextCustomer?.id) {
      try {
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("indocia-token")
            : null;
        const res = await fetch(
          `/api/business/customers/${nextCustomer.id}/wallet`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
        );
        if (res.ok) {
          const data = await res.json();
          if (requestId === customerRequest.current) {
            setWalletInfo(data.wallet || data);
          }
        }
      } catch {}
    }

    if (!nextCustomer?.id || !modulesRef.current.includes("membership")) return;

    const result = await lookupMembership(nextCustomer.id);

    if (requestId === customerRequest.current && result?.membership) {
      setMembership(result.membership);
    }
  }, []);

  const clearCustomer = useCallback(() => {
    customerRequest.current += 1;
    setCustomer(null);
    setMembership(null);
    setWalletInfo(null);
    setPaymentMode("cash");
  }, []);

  return { customerRequest, modulesRef, selectCustomer, clearCustomer };
}
