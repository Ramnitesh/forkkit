"use client";

import { useEffect, useRef } from "react";

/*
 * Reloads a notification feed when a web push for it arrives. The service worker
 * passes each push on to open pages; nothing here runs on a timer or on tab
 * focus. Apart from this, a feed loads when the page opens and when its bell is
 * clicked.
 */

export const PUSH_MESSAGE = "indocia:push";

export function usePushRefresh(refresh, { enabled = true, forCustomer = false }) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!enabled || !worker) return undefined;

    const onMessage = ({ data }) => {
      if (data?.type === PUSH_MESSAGE && data.forCustomer === forCustomer) {
        refreshRef.current();
      }
    };

    worker.addEventListener("message", onMessage);
    worker.startMessages?.();

    return () => worker.removeEventListener("message", onMessage);
  }, [enabled, forCustomer]);
}
