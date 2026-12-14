"use client";

import { useEffect, useState } from "react";

const KEY = "indocia-sidebar-compact";

/* Whether the desktop sidebar is shrunk to icons; remembered on this device. */
export function useSidebarCompact() {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    setCompact(localStorage.getItem(KEY) === "1");
  }, []);

  const toggle = () => {
    localStorage.setItem(KEY, compact ? "0" : "1");
    setCompact(!compact);
  };

  return [compact, toggle];
}
