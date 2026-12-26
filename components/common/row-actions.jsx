"use client";

import { MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/* The menu renders in a portal, but its events still bubble to the row that holds it. */
const keep = (event) => event.stopPropagation();

/* The actions that change the card itself sit at the top of a details header; set `top` on an action to override. */
const isCardAction = (item) => item.top ?? /^(edit|cancel|delete|remove)\b/i.test(item.label);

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
 * - desktopAll (the header card of a details page): on a wide screen every action is a button with
 *   its name - Edit, Cancel and Delete types at the top right, the related actions at the bottom
 *   right of the card, level with its last line. On a phone the
 *   every action sits behind "more".
 */
export default function RowActions({ actions, label = "More actions", showLabel = false, maxInline = 1, desktopAll = false, className }) {
  const items = (actions || []).filter(Boolean);
  if (!items.length) return null;

  const allIcons = items.every((item) => item.icon);
  const inline = items.length === 1 || (items.length <= maxInline && allIcons);
  const row = (labelled) => items.map((item) => <SingleAction key={item.label} action={item} showLabel={labelled} />);

  /*
   * A details page's header card. It lays its actions out in two places - the first button at the
   * top right, the related ones at the bottom right, level with the card's last line - so this renders
   * them bare and lets the card's right-hand column space them. A phone gets the first button plus "more".
   */
  if (desktopAll && items.length > 1) {
    /* Edit, cancel and delete change the card itself and go on top; the rest are related actions. */
    const onTop = items.filter(isCardAction);
    const top = onTop.length ? onTop : [items[0]];
    const related = items.filter((item) => !top.includes(item));
    /* Three related buttons to a row; any more go on a second row. */
    const relatedRows = [related.slice(0, 3), related.slice(3)].filter((row) => row.length);

    return (
      <>
        <span className={cn("shrink-0 items-center gap-1", className)} onClick={keep} onKeyDown={keep}>
          <span className="inline-flex md:hidden">
            <ActionsMenu items={items} label={label} />
          </span>
          <span className="hidden flex-wrap items-center justify-end gap-2 md:flex">
            {top.map((item) => (
              <SingleAction key={item.label} action={item} showLabel={showLabel} />
            ))}
          </span>
        </span>
        {related.length > 0 && (
          <span className="hidden flex-col items-end gap-2 md:flex" onClick={keep} onKeyDown={keep}>
            {relatedRows.map((row, index) => (
              <span key={index} className="flex items-center justify-end gap-2">
                {row.map((item) => (
                  <SingleAction key={item.label} action={item} showLabel={showLabel} />
                ))}
              </span>
            ))}
          </span>
        )}
      </>
    );
  }

  return (
    <span className={cn("inline-flex shrink-0", className)} onClick={keep} onKeyDown={keep}>
      {inline ? (
        <span className="inline-flex items-center gap-0.5">{row(showLabel && items.length === 1)}</span>
      ) : (
        <ActionsMenu items={items} label={label} />
      )}
    </span>
  );
}
