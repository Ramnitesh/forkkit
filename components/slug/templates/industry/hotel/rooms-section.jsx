"use client";

import { CalendarDays } from "lucide-react";
import { SectionHeading, UpgradeNotice } from "../shared/ui";
import RoomCard from "./room-card";

/* Available rooms for the chosen dates. */
export default function RoomsSection({
  t,
  ent,
  previewMode,
  stayTimes,
  checkIn,
  checkOut,
  guests,
  nights,
  roomsCount,
  rooms,
  roomsLoading,
  visibleRooms,
  roomAvailability,
  roomQuantities,
  maxRoomUnits,
  bumpRoomQuantity,
  reserveRoom,
}) {
  return (
    <section
      id="rooms"
      className="mx-auto max-w-6xl scroll-mt-40 px-4 py-12 md:px-8"
    >
      <SectionHeading eyebrow="Rooms & stays" title="Available rooms" />

      {previewMode && !ent.canBook && (
        <div className="mb-5">
          <UpgradeNotice
            title="Room bookings are off"
            body="This layout is built around reservations. Add the bookings flow (Growth plan) to turn the room search into real bookings - customers currently enquire via WhatsApp instead."
          />
        </div>
      )}

      {!ent.bookings && previewMode && ent.canBook && (
        <div className="mb-5">
          <UpgradeNotice
            title="Bookings need the Growth plan"
            body="Customers can still browse rooms and enquire on WhatsApp. Upgrade to accept reservations on the storefront."
          />
        </div>
      )}

      {nights > 0 && visibleRooms.length > 0 && (
        <p className="mb-5 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-slate-900/5 px-4 py-2 text-xs font-semibold text-slate-600">
          <CalendarDays className="h-3.5 w-3.5" />
          {checkIn} → {checkOut}
          <span className="text-slate-300">·</span>
          {nights} {nights === 1 ? "night" : "nights"}
          <span className="text-slate-300">·</span>
          {guests} {guests === 1 ? "guest" : "guests"}
          <span className="text-slate-300">·</span>
          {roomsCount} {roomsCount === 1 ? "room" : "rooms"}
        </p>
      )}

      {roomsLoading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-56 animate-pulse rounded-3xl bg-slate-200/70"
            />
          ))}
        </div>
      ) : visibleRooms.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-500">
          {rooms.length === 0
            ? "Rooms are being added. Please check back soon."
            : `No room types have ${roomsCount} ${
                roomsCount === 1 ? "room" : "rooms"
              } available for these dates.`}
        </p>
      ) : (
        <div className="space-y-4">
          {visibleRooms.map((room, index) => (
            <RoomCard
              key={room.id}
              room={room}
              index={index}
              t={t}
              ent={ent}
              stayTimes={stayTimes}
              nights={nights}
              roomsCount={roomsCount}
              roomAvailability={roomAvailability}
              roomQuantities={roomQuantities}
              maxRoomUnits={maxRoomUnits}
              bumpRoomQuantity={bumpRoomQuantity}
              reserveRoom={reserveRoom}
            />
          ))}
        </div>
      )}
    </section>
  );
}
