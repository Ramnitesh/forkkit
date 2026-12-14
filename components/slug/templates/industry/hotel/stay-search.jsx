"use client";

import { Button } from "@/components/ui/button";
import { CalendarDays } from "lucide-react";
import { nextStayDate, stayDate } from "../shared/stay-dates";

/* Check-in, check-out, guests and rooms. */
export default function StaySearch({
  checkIn,
  checkOut,
  guests,
  roomsCount,
  onCheckIn,
  onCheckOut,
  onGuests,
  onRoomsCount,
  onSubmit,
}) {
  const today = stayDate(0);

  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-5 md:items-end"
    >
      <label className="col-span-1">
        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
          Check-in
        </span>
        <input
          type="date"
          value={checkIn}
          min={today}
          onChange={(event) => onCheckIn(event.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        />
      </label>

      <label className="col-span-1">
        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
          Check-out
        </span>
        <input
          type="date"
          value={checkOut}
          min={nextStayDate(checkIn)}
          onChange={(event) => onCheckOut(event.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        />
      </label>

      <label className="col-span-1">
        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
          Guests
        </span>
        <input
          type="number"
          min="1"
          value={guests}
          onChange={(event) =>
            onGuests(Math.max(1, Number(event.target.value) || 1))
          }
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        />
      </label>

      <label className="col-span-1">
        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
          Rooms
        </span>
        <input
          type="number"
          min="1"
          value={roomsCount}
          onChange={(event) =>
            onRoomsCount(Math.max(1, Number(event.target.value) || 1))
          }
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        />
      </label>

      <Button
        type="submit"
        className="col-span-2 h-[42px] md:col-span-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      >
        <CalendarDays className="h-4 w-4" />
        Check availability
      </Button>
    </form>
  );
}
