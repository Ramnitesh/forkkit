"use client";

import { useEffect, useRef } from "react";

export default function useNewCategoryHeaderAction(loading, openNew) {
  const openNewRef = useRef(openNew);
  openNewRef.current = openNew;

  useEffect(() => {
    const action = {
      label: "New Categories",
      onClick: () => openNewRef.current(),
      disabled: loading,
    };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(
      new CustomEvent("forkkit:header-action", { detail: action }),
    );

    return () => {
      if (window.__forkkitHeaderAction === action) {
        window.__forkkitHeaderAction = null;
      }
      window.dispatchEvent(
        new CustomEvent("forkkit:header-action", { detail: null }),
      );
    };
  }, [loading]);
}
