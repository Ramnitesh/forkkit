"use client";

import * as React from "react";

export function AsyncSubmitForm({ onSubmit, children, className, ...props }) {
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
    <form
      {...props}
      className={className}
      onSubmit={handleSubmit}
      aria-busy={pending || undefined}
    >
      {/* The fieldset shares the form's classes because `display: contents`
          removes its box from the layout — spacing utilities such as
          `space-y-*` must live on the fieldset to reach its children. */}
      <fieldset
        disabled={pending}
        className={`contents ${className ?? ""}`}
        style={{ display: "contents" }}
      >
        {children}
      </fieldset>
    </form>
  );
}
