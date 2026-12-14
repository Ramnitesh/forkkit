"use client";

import { Check } from "lucide-react";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

/* Category entry in the small-screen dropdown. */
export function CategoryOption({ active, icon, name, primaryColor, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm transition ${active ? "font-semibold" : ""} bg-primary text-primary-foreground hover:bg-primary/90`}
      style={
        active
          ? {
              backgroundColor: `${primaryColor}12`,
              color: getReadableTextColor(primaryColor, "#ffffff"),
            }
          : {}
      }
    >
      <span className="flex items-center gap-3">
        <span className="text-lg">{icon}</span>
        <span>{name}</span>
      </span>

      {active && (
        <Check
          className="h-4 w-4"
          style={{
            color: getReadableTextColor(primaryColor, "#ffffff"),
          }}
        />
      )}
    </button>
  );
}

/* Category button in the wide-screen row. */
export function CategoryPill({ active, icon, name, primaryColor, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition ${
        active
          ? "shadow-md"
          : "border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }`}
      style={
        active
          ? {
              backgroundColor: primaryColor,
              color: getReadableColor(primaryColor),
            }
          : {}
      }
    >
      <span className="mr-1">{icon}</span>
      {name}
    </button>
  );
}
