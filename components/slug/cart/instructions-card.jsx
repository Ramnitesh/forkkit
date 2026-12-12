"use client";

import { Textarea } from "@/components/ui/textarea";

export function InstructionsCard({ isSalon, form, setForm, brandSoftStyle }) {
  const toggleInstruction = (instruction) => {
    setForm((prev) => {
      const existing = prev.notes
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);

      const hasInstruction = existing.some(
        (part) => part.toLowerCase() === instruction.toLowerCase(),
      );

      return {
        ...prev,
        notes: hasInstruction
          ? existing
              .filter(
                (part) => part.toLowerCase() !== instruction.toLowerCase(),
              )
              .join(", ")
          : [...existing, instruction].join(", "),
      };
    });
  };

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">
          {isSalon ? "Additional notes" : "Special Instructions"}
        </h2>
        <span className="text-xs text-slate-400">Optional</span>
      </div>

      <Textarea
        rows={2}
        value={form.notes}
        onChange={(e) =>
          setForm((prev) => ({
            ...prev,
            notes: e.target.value,
          }))
        }
        maxLength={100}
        placeholder={
          isSalon
            ? "Any preference or special request..."
            : "Write any landmark, directions or customization note here..."
        }
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          "Avoid ringing bell",
          "Leave at door",
          "Call before arrival",
        ].map((chip) => {
          const active = form.notes
            .toLowerCase()
            .includes(chip.toLowerCase());

          return (
            <button
              key={chip}
              type="button"
              onClick={() => toggleInstruction(chip)}
              className={`rounded-full flex items-center px-3 py-1 text-xs font-medium transition ${
                active
                  ? "text-slate-900"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
              style={active ? brandSoftStyle : undefined}
            >
              🔔 {chip}
              {active && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`Remove ${chip}`}
                  className="ml-2 -mr-1 grid h-4 w-4 cursor-pointer place-items-center rounded-full bg-rose-500/10 text-[10px] font-bold text-rose-500 hover:bg-rose-500/20"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    toggleInstruction(chip);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.stopPropagation();
                      e.preventDefault();
                      toggleInstruction(chip);
                    }
                  }}
                >
                  ×
                </span>
              )}
            </button>
          );
        })}
      </div>
    </article>
  );
}
