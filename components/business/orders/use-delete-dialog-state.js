"use client";

import { useState, useRef } from "react";

/* The delete confirmation. */
export function useDeleteDialogState() {
  /* ============================================================
     DELETE CONFIRMATION
  ============================================================ */

  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    order: null,
  });

  const [deleting, setDeleting] = useState(false);

  // Guards against a double-click firing two deletes before the busy state
  // has re-rendered the dialog's disabled buttons.
  const deleteInFlight = useRef(false);

  return {
    confirmDelete,
    setConfirmDelete,
    deleting,
    setDeleting,
    deleteInFlight,
  };
}
