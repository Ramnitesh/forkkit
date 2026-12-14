"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatTimeShort } from "@/lib/business/business-hours";
import { Clock, Sparkles, Users } from "lucide-react";
import { formatInr } from "../shared/ui";

/* One room type: photo, facilities, price and how many to book. */
export default function RoomCard({
  room,
  index,
  t,
  ent,
  stayTimes,
  nights,
  roomsCount,
  roomAvailability,
  roomQuantities,
  maxRoomUnits,
  bumpRoomQuantity,
  reserveRoom,
}) {
  const info = roomAvailability[room.id];

  const remaining =
    info && typeof info.remaining === "number"
      ? info.remaining
      : null;

  const soldOut = remaining !== null && remaining <= 0;

  const price = Number(room.price || 0);

  const quantity = Math.min(
    roomQuantities[room.id] || roomsCount,
    maxRoomUnits(room, remaining),
  );

  const total = price * quantity * Math.max(1, nights);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.2) }}
    >
      <Card
        role="button"
        tabIndex={0}
        aria-label={`Reserve ${room.name}`}
        onClick={(event) => {
          if (event.target.closest("button, a") || soldOut) return;
          reserveRoom(room, quantity);
        }}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ") &&
            !soldOut
          ) {
            event.preventDefault();
            reserveRoom(room, quantity);
          }
        }}
        className="cursor-pointer overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:shadow-xl"
      >
        <div className="flex flex-col md:flex-row">
          <div className="relative h-52 w-full shrink-0 overflow-hidden bg-slate-100 md:h-auto md:w-72">
            {room.images?.[0] ? (
              <img
                src={room.images[0]}
                alt={room.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-4xl">
                🛏️
              </div>
            )}

            <span
              className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-white ${soldOut ? "bg-rose-600" : remaining !== null && remaining <= 3 ? "bg-amber-500" : "bg-emerald-600"}`}
            >
              {soldOut
                ? "Sold out"
                : remaining !== null && remaining <= 3
                  ? `Only ${remaining} left`
                  : "Available"}
            </span>
          </div>

          <div className="flex flex-1 flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  {room.name}
                </h3>

                <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {room.type || "room"}
                  {room.zone ? ` · ${room.zone}` : ""}
                </p>
              </div>
            </div>

            {Number(room.capacity) > 0 && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Users className="h-3.5 w-3.5" />
                Sleeps up to {room.capacity}{" "}
                {Number(room.capacity) === 1 ? "guest" : "guests"}
              </p>
            )}

            {room.description && (
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {room.description}
              </p>
            )}

            {Array.isArray(room.amenities) &&
              room.amenities.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {/*
                   * Only what this room actually owns, plus the
                   * shared list when the owner opted in - both
                   * already merged by the resources API.
                   */}
                  {room.amenities.map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {label}
                    </span>
                  ))}
                </div>
              )}

            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Check-in {formatTimeShort(stayTimes.checkIn)} ·
              Check-out {formatTimeShort(stayTimes.checkOut)}
            </p>

            <div className="mt-auto flex items-end justify-between gap-3 pt-5">
              <div>
                {price > 0 ? (
                  <>
                    <p className="text-xl font-black text-slate-900">
                      {formatInr(price)}
                      <span className="ml-1 text-xs font-medium text-slate-400">
                        / night
                      </span>
                    </p>

                    {nights > 1 && (
                      <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                        {formatInr(total)} for {nights} nights
                        {quantity > 1 ? ` · ${quantity} rooms` : ""}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-sm font-semibold text-slate-500">
                    Enquire for price
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!soldOut && (
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-1.5 py-1">
                    <button
                      type="button"
                      onClick={() =>
                        bumpRoomQuantity(room, -1, remaining)
                      }
                      className="grid h-6 w-6 place-items-center rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100"
                      aria-label={`Fewer ${room.name} rooms`}
                    >
                      −
                    </button>

                    <span className="w-5 text-center text-sm font-bold text-slate-900">
                      {quantity}
                    </span>

                    <button
                      type="button"
                      disabled={
                        quantity >= maxRoomUnits(room, remaining)
                      }
                      onClick={() =>
                        bumpRoomQuantity(room, 1, remaining)
                      }
                      className="grid h-6 w-6 place-items-center rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={`More ${room.name} rooms`}
                    >
                      +
                    </button>
                  </div>
                )}

                <Button
                  disabled={soldOut}
                  onClick={() =>
                    !soldOut && reserveRoom(room, quantity)
                  }
                  style={{
                    backgroundColor: t.primaryColor || "#1e293b",
                    color: "#fff",
                  }}
                >
                  {soldOut
                    ? "Sold out"
                    : ent.bookings
                      ? "Select room"
                      : "Enquire"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
