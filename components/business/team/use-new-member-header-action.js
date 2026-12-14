"use client";

import { useEffect, useRef } from "react";

export default function useNewMemberHeaderAction(isOwner, ready, setShowAdd) {
  const openAddRef = useRef(() => setShowAdd(true));
  openAddRef.current = () => setShowAdd(true);

  useEffect(() => {
    if (!isOwner) return undefined;

    const action = {
      label: "New Member",
      onClick: () => openAddRef.current(),
      disabled: !ready,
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
  }, [isOwner, ready]);
}
