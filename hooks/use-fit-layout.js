"use client";

import { useCallback, useRef } from "react";

/*
 * Table or compact rows, by the room the list actually has - not by device. Put the returned
 * ref on the list's wrapper, give that wrapper the `group/fit` class, and style the two layouts
 * with `group-data-[fit=table]/fit:...`: the table is shown once the wrapper is at least
 * `minWidth` px wide (a tablet, a laptop with the menu open, or a phone turned sideways can all
 * qualify), the rows otherwise.
 *
 * It is a callback ref, so a wrapper that appears later (after a loading state) is still measured,
 * and it writes a data attribute instead of using state, so a resize never re-renders the list.
 */
export function useFitLayout(minWidth = 720) {
  const observer = useRef(null);

  return useCallback(
    (node) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!node) return;

      const apply = () => {
        node.dataset.fit = node.clientWidth >= minWidth ? "table" : "cards";
      };
      apply();

      if (typeof ResizeObserver !== "undefined") {
        observer.current = new ResizeObserver(apply);
        observer.current.observe(node);
      }
    },
    [minWidth],
  );
}
