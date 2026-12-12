"use client";

import { useCallback, useEffect, useState } from "react";

/*
 * Register dialogs hold their in-progress rows in local state. Cancel,
 * Escape and a backdrop click used to drop them silently, so every dialog
 * that takes input asks once before discarding. Explicit commits (Use
 * customer, Add item, Apply, Use split) call onOpenChange(false) directly
 * and skip the guard - those are deliberate actions, not accidents.
 */
export function useDiscardGuard(open, dirty, onClose) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) setConfirmOpen(false);
  }, [open]);

  const requestClose = useCallback(() => {
    if (dirty && !confirmOpen) {
      setConfirmOpen(true);
      return;
    }

    setConfirmOpen(false);
    onClose();
  }, [confirmOpen, dirty, onClose]);

  return { requestClose, confirmOpen, setConfirmOpen };
}
