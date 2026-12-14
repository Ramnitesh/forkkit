"use client";

export function ResourcePicker({
  resourceNoun,
  resources,
  selectedResourceId,
  applyResourceSelection,
  selectedResourceQuantities,
  maxResourceUnits,
  bumpResourceQuantity,
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
        Choose your {resourceNoun}{" "}
        <span className="font-normal text-neutral-400">
          (optional)
        </span>
      </label>

      {/*
       * With more than one table the guest should see the pool
       * size up front - picking a single resource scopes
       * availability to just that table.
       */}
      {resources.length > 1 && selectedResourceId === "" && (
        <p className="mb-2 text-[11px] text-neutral-500">
          {resources.length} {resourceNoun}
          {resources.length > 1 ? "s" : ""} in total. Pick one to
          see its times, or stay on Any.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => applyResourceSelection({})}
          className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${selectedResourceId === "" ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-600"}`}
        >
          Any
        </button>

        {resources.map((resource) => {
          const selected = selectedResourceId === resource.id;

          const quantity =
            selectedResourceQuantities[resource.id] || 0;

          const maxUnits = maxResourceUnits(resource.id);

          return (
            <div
              key={resource.id}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${selected ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-600"}`}
            >
              <button
                type="button"
                onClick={() =>
                  applyResourceSelection({
                    [resource.id]: quantity || 1,
                  })
                }
                className="flex min-w-0 items-center text-left"
              >
                {resource.name}

                {Number(resource.bookingsToday) > 0 && (
                  <span
                    className={`ml-1 text-[10px] ${selected ? "text-white/70" : "text-neutral-400"}`}
                  >
                    {resource.bookingsToday} booked today
                  </span>
                )}
              </button>

              {selected && (
                <span className="flex shrink-0 items-center gap-1 border-l border-white/20 pl-2">
                  <button
                    type="button"
                    onClick={() =>
                      bumpResourceQuantity(resource.id, -1)
                    }
                    className="grid h-5 w-5 place-items-center rounded-full border border-white/30 text-xs font-bold"
                    aria-label={`Remove one ${resource.name}`}
                  >
                    −
                  </button>

                  <span className="w-4 text-center font-bold">
                    {quantity}
                  </span>

                  <button
                    type="button"
                    disabled={quantity >= maxUnits}
                    onClick={() =>
                      bumpResourceQuantity(resource.id, 1)
                    }
                    className="grid h-5 w-5 place-items-center rounded-full border border-white/30 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Add one ${resource.name}`}
                  >
                    +
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Photo gallery of the selected resource */}
      {selectedResourceId &&
        resources.find(
          (resource) => resource.id === selectedResourceId,
        )?.images?.length > 0 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {resources
              .find(
                (resource) => resource.id === selectedResourceId,
              )
              .images.map((src, index) => (
                <img
                  key={index}
                  src={src}
                  alt={
                    resources.find(
                      (resource) =>
                        resource.id === selectedResourceId,
                    )?.name || "Resource"
                  }
                  className="h-20 w-28 shrink-0 rounded-xl border border-neutral-200 object-cover"
                />
              ))}
          </div>
        )}
    </div>
  );
}
