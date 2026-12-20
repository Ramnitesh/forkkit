"use client";

import { CalendarDays } from "lucide-react";
import { nextStayDate, stayNights } from "../shared/stay-dates";
import StaySearch from "./stay-search";

/* The stay search bar. */
export default function AvailabilitySection({
  t,
  checkIn,
  checkOut,
  guests,
  roomsCount,
  setCheckIn,
  setCheckOut,
  setGuests,
  setRoomsCount,
  scrollToRooms,
}) {
  return (
    <section
      id="availability"
      className="scroll-mt-40 border-y border-slate-200 bg-white py-6"
    >
      <div className="mx-auto max-w-7xl px-3 md:px-4">
        <div className="mb-3 flex items-center gap-2">
          <CalendarDays
            className="h-4 w-4"
            style={{ color: t.primaryColor || "#1e293b" }}
          />
          <h2 className="text-sm font-black uppercase tracking-wide text-slate-700">
            Check availability
          </h2>
        </div>

        <StaySearch
          checkIn={checkIn}
          checkOut={checkOut}
          guests={guests}
          roomsCount={roomsCount}
          onCheckIn={(value) => {
            setCheckIn(value);

            if (stayNights(value, checkOut) < 1) {
              setCheckOut(nextStayDate(value));
            }
          }}
          onCheckOut={setCheckOut}
          onGuests={setGuests}
          onRoomsCount={setRoomsCount}
          onSubmit={scrollToRooms}
        />
      </div>
    </section>
  );
}
