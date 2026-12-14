"use client";

import { MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/* The menu renders in a portal, but its events still bubble to the row that holds it. */
const keep = (event) => event.stopPropagation();

/* One action needs no menu. It is an icon, or a button with its name where there is room. */
function SingleAction({ action: { label, icon: Icon, onSelect, disabled, destructive }, showLabel }) {
  return (
    <Button
      type="button"
      variant={showLabel ? "outline" : "ghost"}
      size={showLabel ? "sm" : "icon"}
      className={cn(!showLabel && "h-8 w-8 text-muted-foreground", destructive && "text-danger")}
      disabled={disabled}
      onClick={() => onSelect()}
      title={showLabel ? undefined : label}
      aria-label={showLabel ? undefined : label}
    >
      {Icon && <Icon className="h-4 w-4" />}
      {showLabel && label}
    </Button>
  );
}

/*
 * A row's actions. A row never shows more than one button: two or more go behind "more".
 * actions: [{ label, icon, onSelect, disabled, destructive }]; false entries are skipped.
 */
export default function RowActions({ actions, label = "More actions", showLabel = false, className }) {
  const items = (actions || []).filter(Boolean);
  if (!items.length) return null;

  return (
    <span className={cn("inline-flex shrink-0", className)} onClick={keep} onKeyDown={keep}>
      {items.length === 1 ? (
        <SingleAction action={items[0]} showLabel={showLabel} />
      ) : (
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
      )}
    </span>
  );
}
