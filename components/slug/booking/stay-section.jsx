"use client";

import { CalendarDays, Check } from "lucide-react";
import { getReadableTextColor, getReadableColor } from "@/lib/utils";
import { formatTime } from "./date-utils";

export function StaySection({
  stayTimes,
  stayNights,
  guests,
  selectedResourceUnits,
  date,
  checkOut,
  setCheckOut,
  setGuests,
  showAllRooms,
  visibleStayResources,
  selectedResourceIds,
  setShowAllRooms,
  t,
  resources,
  roomsFilter,
  roomAvailability,
  selectedResourceQuantities,
  maxResourceUnits,
  toggleStayRoom,
  bumpResourceQuantity,
  stayTotal,
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-neutral-900">
            Your stay
          </h2>

          <p className="mt-0.5 text-xs text-neutral-500">
            Check-in {formatTime(stayTimes.checkIn)} · Check-out{" "}
            {formatTime(stayTimes.checkOut)} · {stayNights}{" "}
            {stayNights === 1 ? "night" : "nights"} · {guests}{" "}
            {Number(guests) === 1 ? "guest" : "guests"} ·{" "}
            {selectedResourceUnits}{" "}
            {selectedResourceUnits === 1 ? "room" : "rooms"}
          </p>
        </div>

        <CalendarDays size={19} className="text-neutral-400" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
            Check-in
          </label>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-3 text-sm font-medium text-neutral-900">
            {date}
            <span className="mt-0.5 block text-[10px] font-normal text-neutral-500">
              {formatTime(stayTimes.checkIn)}
            </span>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
            Check-out
          </label>

          <input
            type="date"
            value={checkOut}
            min={date}
            onChange={(event) => setCheckOut(event.target.value)}
            className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-sm font-medium text-neutral-900 outline-none transition focus:border-neutral-400"
          />

          <span className="mt-0.5 block text-[10px] font-normal text-neutral-500">
            {formatTime(stayTimes.checkOut)}
          </span>
        </div>
      </div>

      {/* Guests from the hotel search; room count lives per room below */}
      <div className="mt-4">
        <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
          Guests
        </label>

        <select
          value={guests}
          onChange={(event) => setGuests(event.target.value)}
          className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-sm font-medium text-neutral-900 outline-none transition focus:border-neutral-400"
        >
          {Array.from({ length: 20 }, (_, index) => index + 1).map(
            (value) => (
              <option key={value} value={value}>
                {value} {value === 1 ? "guest" : "guests"}
              </option>
            ),
          )}
        </select>
      </div>

      {/* Room selection */}
      <div className="mt-5">
        {/*
         * Arriving from a room card shows just that room, marked as
         * selected. The explicit action reveals the full list; a guest
         * who arrived with no selection sees every room as before.
         */}
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-neutral-700">
            {showAllRooms
              ? "Choose rooms"
              : `${selectedResourceUnits} selected ${
                  selectedResourceUnits === 1 ? "room" : "rooms"
                }`}
          </p>

          {!showAllRooms &&
            visibleStayResources.some(
              (room) => !selectedResourceIds.includes(room.id),
            ) && (
              <button
                type="button"
                onClick={() => setShowAllRooms(true)}
                className="text-xs font-semibold underline underline-offset-2 hover:opacity-70"
                style={{ color: getReadableTextColor(t.primaryColor) }}
              >
                Add more rooms
              </button>
            )}
        </div>

        {resources.length === 0 ? (
          <div className="rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
            No rooms are listed yet.
          </div>
        ) : visibleStayResources.length === 0 ? (
          <div className="rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
            No room types have {roomsFilter}{" "}
            {roomsFilter === 1 ? "room" : "rooms"} available for these
            dates.
          </div>
        ) : (
          <>
            {showAllRooms && (
              <p className="mb-2 text-[11px] text-neutral-500">
                Only room types with {roomsFilter}{" "}
                {roomsFilter === 1 ? "room" : "rooms"} available are
                shown. Tap one to add it, then choose how many.
              </p>
            )}

            <div className="space-y-2.5">
              {(showAllRooms
                ? visibleStayResources
                : resources.filter((room) =>
                    selectedResourceIds.includes(room.id),
                  )
              ).map((room) => {
                const info = roomAvailability[room.id];

                const remaining =
                  info && typeof info.remaining === "number"
                    ? info.remaining
                    : null;

                const soldOut = remaining !== null && remaining <= 0;

                const selected = selectedResourceIds.includes(room.id);

                const price = Number(room.price || 0);

                const quantity =
                  selectedResourceQuantities[room.id] || 0;
                const maxUnits = maxResourceUnits(room.id);

                return (
                  <div
                    key={room.id}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 transition ${selected ? "border-transparent shadow-sm" : "border-neutral-200 bg-white"} ${soldOut ? "cursor-not-allowed opacity-60" : ""}`}
                    style={
                      selected
                        ? {
                            backgroundColor: `${
                              t.primaryColor || "#111827"
                            }14`,
                            borderColor: t.primaryColor || "#111827",
                          }
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      disabled={soldOut}
                      onClick={() =>
                        !soldOut && !selected && toggleStayRoom(room.id)
                      }
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${selected ? "border-transparent" : "border-neutral-300"}`}
                            style={
                              selected
                                ? {
                                    backgroundColor:
                                      t.primaryColor || "#111827",
                                    color: getReadableColor(
                                      t.primaryColor || "#111827",
                                    ),
                                  }
                                : undefined
                            }
                          >
                            {selected ? <Check size={11} /> : null}
                          </span>

                          <p className="truncate text-sm font-semibold text-neutral-900">
                            {room.name}
                          </p>

                          {selected &&
                            selectedResourceIds[0] === room.id && (
                              <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-neutral-500">
                                Primary
                              </span>
                            )}
                        </div>

                        <p className="mt-0.5 pl-6 text-[11px] text-neutral-500">
                          {room.type || "room"}
                          {Number(room.capacity) > 1
                            ? ` · up to ${room.capacity} guests`
                            : ""}
                        </p>

                        {room.description && (
                          <p className="mt-0.5 line-clamp-1 pl-6 text-[11px] text-neutral-500">
                            {room.description}
                          </p>
                        )}

                        {Array.isArray(room.amenities) &&
                          room.amenities.length > 0 && (
                            <p className="mt-0.5 line-clamp-1 pl-6 text-[11px] text-neutral-400">
                              {room.amenities.slice(0, 3).join(" · ")}
                              {room.amenities.length > 3
                                ? ` · +${room.amenities.length - 3}`
                                : ""}
                            </p>
                          )}

                        <span
                          className={`mt-1 inline-block pl-6 text-[11px] font-semibold ${soldOut ? "text-rose-600" : remaining !== null && remaining <= 3 ? "text-amber-600" : "text-emerald-600"}`}
                        >
                          {soldOut
                            ? "Sold out for these dates"
                            : remaining !== null && remaining <= 3
                              ? `Only ${remaining} left`
                              : "Available"}
                        </span>
                      </div>

                      <div className="shrink-0 text-right">
                        {price > 0 && (
                          <>
                            <p className="text-sm font-bold text-neutral-900">
                              ₹{price.toLocaleString("en-IN")}
                            </p>

                            <p className="text-[10px] text-neutral-400">
                              per night
                            </p>
                          </>
                        )}
                      </div>
                    </button>

                    {selected && (
                      <div className="flex shrink-0 items-center gap-1.5 border-l border-black/10 pl-3">
                        <button
                          type="button"
                          onClick={() =>
                            bumpResourceQuantity(room.id, -1)
                          }
                          className="grid h-6 w-6 place-items-center rounded-full border border-neutral-300 bg-white text-sm font-bold text-neutral-600"
                          aria-label={`Remove one ${room.name}`}
                        >
                          −
                        </button>

                        <span className="w-5 text-center text-sm font-bold text-neutral-900">
                          {quantity}
                        </span>

                        <button
                          type="button"
                          disabled={quantity >= maxUnits || soldOut}
                          onClick={() =>
                            bumpResourceQuantity(room.id, 1)
                          }
                          className="grid h-6 w-6 place-items-center rounded-full border border-neutral-300 bg-white text-sm font-bold text-neutral-600 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label={`Add one ${room.name}`}
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {showAllRooms && selectedResourceIds.length === 0 && (
              <p className="mt-2 text-[11px] text-amber-700">
                Pick at least one room to continue.
              </p>
            )}

            {selectedResourceUnits > 1 && (
              <p className="mt-2 text-[11px] text-neutral-500">
                {selectedResourceUnits} rooms selected · ₹
                {stayTotal.toLocaleString("en-IN")} for{" "}
                {Math.max(1, stayNights)}{" "}
                {stayNights === 1 ? "night" : "nights"}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
