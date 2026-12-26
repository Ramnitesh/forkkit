"use client";

import { useState } from "react";
import { Check, UserRound, X } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/* One colour per staff member, the same every time, so a bill reads at a glance. */
const TONES = [
  "border-sky-200 bg-sky-100 text-sky-700",
  "border-emerald-200 bg-emerald-100 text-emerald-700",
  "border-amber-200 bg-amber-100 text-amber-800",
  "border-violet-200 bg-violet-100 text-violet-700",
  "border-rose-200 bg-rose-100 text-rose-700",
  "border-teal-200 bg-teal-100 text-teal-700",
  "border-indigo-200 bg-indigo-100 text-indigo-700",
  "border-orange-200 bg-orange-100 text-orange-800",
];

function toneFor(id) {
  let hash = 0;

  for (const char of String(id || "")) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;

  return TONES[hash % TONES.length];
}

/* "Pankaj Kumar" is PK; one word gives its first two letters. */
function initialsOf(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return "";

  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

function Avatar({ label }) {
  const letters = initialsOf(label);

  return letters ? (
    <span className="text-[9px] font-bold leading-none tracking-tight">{letters}</span>
  ) : (
    <UserRound className="h-3.5 w-3.5" />
  );
}

/*
 * Who did this service, for their commission. A small user icon in the corner
 * of the line opens a searchable single-choice list. A line with no choice of
 * its own follows the bill's assigned staff (the default); picking someone else
 * tags just this line. Staff who cannot change tags see the name only.
 */
export function LineStaffPicker({
  staffId,
  defaultStaffId,
  staff = [],
  readOnly = false,
  disabled = false,
  onChange,
}) {
  const [open, setOpen] = useState(false);

  const effectiveId = staffId || defaultStaffId || "";
  const effective = staff.find((member) => member.id === effectiveId);
  const label = effective?.name || (effectiveId ? "Tagged" : "");

  const dot =
    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition";

  if (readOnly) {
    return label ? (
      <span
        className={`${dot} ${toneFor(effectiveId)}`}
        title={`Staff on this service: ${label}`}
        aria-label={`Staff on this service: ${label}`}
      >
        <Avatar label={effective?.name} />
      </span>
    ) : null;
  }

  const choose = (id) => {
    /* The default staff is "no tag of its own", so the line keeps following the bill. */
    onChange(!id || id === defaultStaffId ? undefined : id);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={`${dot} disabled:cursor-not-allowed disabled:opacity-40 ${
            effectiveId
              ? toneFor(effectiveId)
              : "border-border bg-muted text-muted-foreground hover:text-foreground"
          }`}
          title={label ? `Staff: ${label}` : "Tag staff"}
          aria-label={label ? `Staff: ${label}. Change` : "Tag staff"}
        >
          <Avatar label={effective?.name} />
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-60 p-0">
        <Command>
          <CommandInput
            placeholder="Search staff..."
            className="h-10 min-h-0 border-0 bg-transparent p-0 text-xs shadow-none ring-0 focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none"
          />
          <CommandList>
            <CommandEmpty>
              {staff.length === 0
                ? "Add staff in Team & Staff to tag them here."
                : "No staff found."}
            </CommandEmpty>
            {staffId ? (
              <CommandItem
                value="__clear_staff__ none remove unassign"
                onSelect={() => choose("")}
                className="text-xs text-muted-foreground"
              >
                <X className="mr-2 h-3.5 w-3.5" />
                <span className="flex-1 truncate">
                  {defaultStaffId ? "Remove tag (use bill's staff)" : "No staff (remove tag)"}
                </span>
              </CommandItem>
            ) : null}
            {staff.map((member) => (
              <CommandItem
                key={member.id}
                value={member.name}
                onSelect={() => choose(member.id)}
                className="text-xs"
              >
                <Check
                  className={`mr-2 h-3.5 w-3.5 ${effectiveId === member.id ? "opacity-100" : "opacity-0"}`}
                />
                <span className="flex-1 truncate">{member.name}</span>
                {member.id === defaultStaffId ? (
                  <span className="ml-2 text-[10px] text-muted-foreground">Default</span>
                ) : null}
              </CommandItem>
            ))}
          </CommandList>
          <p className="border-t border-border px-3 py-2 text-[10px] leading-snug text-muted-foreground">
            Commission for this service goes to the selected staff.
          </p>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
