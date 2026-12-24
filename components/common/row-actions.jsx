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

function ActionsMenu({ items, label }) {
  return (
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
  );
}

/*
 * A row's actions: [{ label, icon, onSelect, disabled, destructive }]; false entries are skipped.
 *
 * - Default: one action is a button, two or more go behind "more" (a phone card).
 * - maxInline={3}: up to three actions are icon-only buttons side by side, more go behind "more"
 *   (a table row). Every action needs an icon to be shown this way.
 * - desktopAll: on a wide screen every action is its own button (with its name when showLabel is
 *   set); on a phone they stay behind "more" (the header card of a details page).
 */
export default function RowActions({ actions, label = "More actions", showLabel = false, maxInline = 1, desktopAll = false, className }) {
  const items = (actions || []).filter(Boolean);
  if (!items.length) return null;

  const allIcons = items.every((item) => item.icon);
  const inline = items.length === 1 || (items.length <= maxInline && allIcons);
  const row = (labelled) => items.map((item) => <SingleAction key={item.label} action={item} showLabel={labelled} />);

  return (
    <span className={cn("inline-flex shrink-0", className)} onClick={keep} onKeyDown={keep}>
      {desktopAll && items.length > 1 ? (
        <>
          <span className="hidden flex-wrap items-center justify-end gap-2 md:inline-flex">{row(showLabel)}</span>
          <span className="md:hidden">
            <ActionsMenu items={items} label={label} />
          </span>
        </>
      ) : inline ? (
        <span className="inline-flex items-center gap-0.5">{row(showLabel && items.length === 1)}</span>
      ) : (
        <ActionsMenu items={items} label={label} />
      )}
    </span>
  );
}
