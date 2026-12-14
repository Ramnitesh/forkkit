"use client";

/**
 * Multi-resource picker used by the create form.
 * A booking can reserve more than one table/room/chair, so this is a
 * checkbox list rather than the old single-value select.
 */
export function ResourceMultiPicker({
  resources,
  selectedIds,
  onChange,
  disabled = false,
}) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const ids = Array.isArray(selectedIds) ? selectedIds : [];

  if (!Array.isArray(resources) || resources.length === 0) return null;

  return (
    <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-md border border-border bg-card p-1.5">
      {resources.map((resource) => {
        const checked = selected.has(resource.id);

        return (
          <label
            key={resource.id}
            className={`flex items-center gap-2 rounded px-1.5 py-1 text-xs ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted"}`}
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => {
                if (disabled) return;

                onChange(
                  checked
                    ? ids.filter((id) => id !== resource.id)
                    : [...ids, resource.id],
                );
              }}
              className="h-3.5 w-3.5 rounded border-border accent-primary"
            />

            <span className="truncate font-medium text-foreground">
              {resource.name}
            </span>

            {resource.zone ? (
              <span className="truncate text-[10px] text-muted-foreground/60">
                {resource.zone}
              </span>
            ) : null}

            {resource.isActive === false ? (
              <span className="ml-auto text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                Inactive
              </span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}
