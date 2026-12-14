"use client";

import { useEffect, useRef, useState } from "react";
import { moveItem } from "@/lib/core/move-item";

/* How close to the top or bottom of the screen a drag starts scrolling it. */
const EDGE = 80;
const SCROLL_STEP = 10;

/*
 * Drag to reorder with mouse, touch or arrow keys. Spread `handleProps(id)` on
 * the grip and `itemProps(id)` on the whole row or card.
 *
 * `onChange(next)` runs on every move so the list follows the pointer;
 * `onCommit(next, previous)` runs once, when the item is let go.
 */
export function useDragSort({ group, items, getId, onChange, onCommit, disabled }) {
  const [draggingId, setDraggingId] = useState(null);
  const latest = useRef({});
  latest.current = { items, getId, onChange, onCommit };
  const stop = useRef(null);

  useEffect(() => () => stop.current?.(), []);

  const start = (id, event) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();

    const initial = latest.current.items;
    let current = initial;
    let point = { x: event.clientX, y: event.clientY };
    let lastOver = null;
    let frame = 0;

    const moveToPointer = () => {
      const over = document
        .elementFromPoint(point.x, point.y)
        ?.closest(`[data-sort-group="${group}"]`)?.dataset.sortId;
      if (over === lastOver) return;
      lastOver = over;
      if (!over || over === String(id)) return;

      const { getId: idOf, onChange: change } = latest.current;
      const from = current.findIndex((item) => String(idOf(item)) === String(id));
      const to = current.findIndex((item) => String(idOf(item)) === over);
      const next = moveItem(current, from, to);
      if (next === current) return;
      current = next;
      change(next);
    };

    const scroll = () => {
      const step =
        point.y < EDGE ? -SCROLL_STEP : point.y > window.innerHeight - EDGE ? SCROLL_STEP : 0;
      if (step) {
        window.scrollBy(0, step);
        moveToPointer();
      }
      frame = requestAnimationFrame(scroll);
    };

    const onMove = (e) => {
      point = { x: e.clientX, y: e.clientY };
      moveToPointer();
    };

    const finish = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      stop.current = null;
      setDraggingId(null);
    };

    const onUp = () => {
      finish();
      if (current !== initial) latest.current.onCommit?.(current, initial);
    };

    const onCancel = () => {
      finish();
      if (current !== initial) latest.current.onChange(initial);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    stop.current = finish;
    frame = requestAnimationFrame(scroll);
    setDraggingId(id);
  };

  const onKeyDown = (id, event) => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
    if (!step || disabled) return;
    event.preventDefault();

    const from = items.findIndex((item) => getId(item) === id);
    const next = moveItem(items, from, from + step);
    if (next === items) return;
    onChange(next);
    onCommit?.(next, items);
  };

  return {
    draggingId,
    itemProps: (id) => ({ "data-sort-group": group, "data-sort-id": id }),
    handleProps: (id) => ({
      disabled,
      onPointerDown: (event) => start(id, event),
      onKeyDown: (event) => onKeyDown(id, event),
    }),
  };
}
