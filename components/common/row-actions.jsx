"use client";

import { MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/* The menu renders in a portal, but its events still bubble to the row that holds it. */
const keep = (event) => event.stopPropagation();

/*
 * A phone row's actions behind one "more" button.
 * actions: [{ label, icon, onSelect, disabled, destructive }]; false entries are skipped.
 */
export default function RowActions({ actions, label = "More actions", className }) {
  const items = (actions || []).filter(Boolean);
  if (!items.length) return null;

  return (
    <span className={cn("inline-flex shrink-0", className)} onClick={keep} onKeyDown={keep}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label={label}>
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[10rem]">
          {items.map(({ label: text, icon: Icon, onSelect, disabled, destructive }) => (
            <DropdownMenuItem
              key={text}
              disabled={disabled}
              onSelect={onSelect}
              className={cn("py-2", destructive && "text-danger focus:text-danger")}
            >
              {Icon && <Icon />}
              {text}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
