"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* For search boxes that ask the server. */

/* The value once typing has paused. Emptying the box applies at once. */
export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    if (value === "") {
      setDebounced(value);
      return undefined;
    }
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return value === "" ? value : debounced;
}

/*
 * Replies can arrive out of order. Call at the start of a request; the function
 * it returns says whether that request is still the newest one.
 */
export function useLatestRequest() {
  const sequence = useRef(0);

  return useCallback(() => {
    sequence.current += 1;
    const id = sequence.current;
    return () => id === sequence.current;
  }, []);
}
