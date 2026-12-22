"use client";

import { useState } from "react";
import { Check, ChevronDown, UserRound } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/*
 * Who the bill is assigned to: the same searchable single-choice list as the
 * per-service picker, with its own note. The assigned staff member and the
 * owner can change the bill; it moves to the owner once completed or cancelled.
 */
export function HeaderStaffSelect({
  value,
  label,
  staff = [],
  disabled = false,
  title,
  onChange,
}) {
  const [open, setOpen] = useState(false);

  const choose = (id) => {
    onChange(id);
    setOpen(false);
  };

  /* The owner can be assigned without being on the roster. */
  const extra =
    value && !staff.some((member) => member.id === value)
      ? [{ id: value, name: label || "Owner" }]
      : [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          title={title}
          className="inline-flex max-w-[120px] shrink-0 items-center gap-1 rounded-full border border-input bg-background px-2 py-1 text-[10px] font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-[150px]"
        >
          <UserRound className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span className="truncate">{value ? label || "Assigned" : "Assign staff"}</span>
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground/60" />
        </button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-64 p-0">
        <Command>
          <CommandInput
            placeholder="Search staff..."
            className="h-10 min-h-0 border-0 bg-transparent p-0 text-xs shadow-none ring-0 focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none"
          />
          <CommandList>
            <CommandEmpty>No staff found.</CommandEmpty>
            <CommandItem value="Unassigned owner" onSelect={() => choose("")} className="text-xs">
              <Check className={`mr-2 h-3.5 w-3.5 ${value ? "opacity-0" : "opacity-100"}`} />
              <span className="flex-1 truncate">Unassigned (owner)</span>
            </CommandItem>
            {[...extra, ...staff].map((member) => (
              <CommandItem
                key={member.id}
                value={member.name}
                onSelect={() => choose(member.id)}
                className="text-xs"
              >
                <Check
                  className={`mr-2 h-3.5 w-3.5 ${value === member.id ? "opacity-100" : "opacity-0"}`}
                />
                <span className="flex-1 truncate">{member.name}</span>
              </CommandItem>
            ))}
          </CommandList>
          <p className="border-t border-border px-3 py-2 text-[10px] leading-snug text-muted-foreground">
            Only this staff member and the owner or a manager can change the
            bill. It moves to the owner once completed or cancelled.
          </p>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
