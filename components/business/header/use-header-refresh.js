"use client";

import { useEffect, useRef } from "react";

/*
 * Puts a refresh button in the page header. `onRefresh` may return a promise; the button
 * spins until it settles.
 */
export default function useHeaderRefresh(onRefresh, enabled = true) {
  const ref = useRef(onRefresh);
  ref.current = onRefresh;

  useEffect(() => {
    if (!enabled) return undefined;

    const action = { onClick: () => ref.current() };

    window.__forkkitHeaderRefresh = action;
    window.dispatchEvent(new CustomEvent("forkkit:header-refresh", { detail: action }));

    return () => {
      if (window.__forkkitHeaderRefresh === action) window.__forkkitHeaderRefresh = null;
      window.dispatchEvent(new CustomEvent("forkkit:header-refresh", { detail: null }));
    };
  }, [enabled]);
}
