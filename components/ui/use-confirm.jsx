"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import ConfirmDialog from "@/components/ui/confirm-dialog";

/**
 * Promise-based replacement for window.confirm().
 *
 *   const [confirm, confirmDialog] = useConfirm();
 *
 *   const remove = async () => {
 *     if (!(await confirm("Delete this item?"))) return;
 *     ...
 *   };
 *
 *   return <>{...}{confirmDialog}</>;
 *
 * The dialog is rendered by the hook so callers only await the answer and do
 * not have to juggle open state, resolver state and JSX placement.
 */
export function useConfirm() {
  const [request, setRequest] = useState(null);
  const resolverRef = useRef(null);

  const confirm = useCallback((options) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;

      setRequest(
        typeof options === "string"
          ? {
              title: "Are you sure?",
              message: options,
              confirmText: "Delete",
            }
          : options,
      );
    });
  }, []);

  const settle = useCallback((answer) => {
    setRequest(null);

    const resolve = resolverRef.current;

    resolverRef.current = null;

    if (resolve) resolve(answer);
  }, []);

  const dialog = useMemo(
    () => (
      <ConfirmDialog
        open={Boolean(request)}
        title={request?.title}
        message={request?.message}
        confirmText={request?.confirmText}
        cancelText={request?.cancelText}
        destructive={request?.destructive ?? true}
        busy={request?.busy ?? false}
        onConfirm={() => settle(true)}
        onCancel={() => settle(false)}
      />
    ),
    [request, settle],
  );

  return [confirm, dialog];
}

export default useConfirm;
