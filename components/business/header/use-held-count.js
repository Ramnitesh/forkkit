"use client";

import { useEffect, useState } from "react";
import { HELD_CHANGED_EVENT, readHeldCount } from "@/lib/pos/local-held";

/* The number of held items kept on this device, kept current as the POS holds and recalls them. */
export default function useHeldCount(tenantId) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const update = () => setCount(readHeldCount(tenantId));
    update();
    window.addEventListener(HELD_CHANGED_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(HELD_CHANGED_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, [tenantId]);

  return count;
}
