"use client";

import { GripVertical } from "lucide-react";

/* The grip for useDragSort. `touch-none` keeps a finger drag from scrolling. */
export function DragHandle({ label, className = "", ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title="Drag to reorder"
      className={`flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing disabled:cursor-default disabled:opacity-30 ${className}`}
      {...props}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
