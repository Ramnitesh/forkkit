"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";

export function AsyncSubmitForm({ onSubmit, children, ...props }) {
  const [pending, setPending] = React.useState(false);
  const pendingRef = React.useRef(false);

  const handleSubmit = React.useCallback((event) => {
    if (pendingRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    pendingRef.current = true;
    setPending(true);

    const finish = () => {
      pendingRef.current = false;
      setPending(false);
    };

    let result;
    try {
      result = onSubmit(event);
    } catch (error) {
      finish();
      throw error;
    }

    return Promise.resolve(result).finally(finish);
  }, [onSubmit]);

  return (
    <form {...props} onSubmit={handleSubmit} aria-busy={pending || undefined}>
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {pending && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Submitting...
        </p>
      )}
    </form>
  );
}
