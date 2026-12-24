"use client";

import { useEffect, useRef } from "react";

/* The "+ Wallet" button in the page header (the label gets its plus from the header). */
export default function useAddWalletHeaderAction(enabled, onClick) {
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  useEffect(() => {
    if (!enabled) return undefined;

    const action = { label: "Wallet", onClick: () => onClickRef.current() };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(new CustomEvent("forkkit:header-action", { detail: action }));

    return () => {
      if (window.__forkkitHeaderAction === action) window.__forkkitHeaderAction = null;
      window.dispatchEvent(new CustomEvent("forkkit:header-action", { detail: null }));
    };
  }, [enabled]);
}
