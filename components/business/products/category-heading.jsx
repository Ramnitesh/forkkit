"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CategoryHeading({ group, onAdd, addDisabled }) {
  const { category, total } = group;
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-bold text-foreground">
        {category?.icon && <span className="text-base">{category.icon}</span>}
        <span className="truncate">{category?.name || "Uncategorised"}</span>
        <span className="shrink-0 text-xs font-normal text-muted-foreground">
          ({total} item{total !== 1 ? "s" : ""})
        </span>
      </h2>
      {category && (
        <Button size="sm" variant="outline" onClick={() => onAdd(category.id)} disabled={addDisabled} className="h-7 px-2 text-xs">
          <Plus className="mr-1 h-3 w-3" />
          Add
        </Button>
      )}
    </div>
  );
}

export function EmptyCategory({ group, onAdd, labels }) {
  return (
    <p className="text-center text-sm text-muted-foreground">
      {labels.noItemsInCategory}{" "}
      <button type="button" onClick={() => onAdd(group.category.id)} className="underline">
        {labels.addOne}
      </button>
    </p>
  );
}
