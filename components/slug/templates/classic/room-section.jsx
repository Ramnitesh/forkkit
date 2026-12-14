"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BedDouble, Users, ChevronRight } from "lucide-react";
import { inr } from "./classic-helpers";

/* Rooms of a hotel or guest house, with their booking or enquiry button. */
export default function RoomSection({
  isAccommodation,
  activeCat,
  roomsLoading,
  visibleRooms,
  getRoomAction,
  primaryColor,
  readablePrimary,
}) {
  return (
    isAccommodation &&
      activeCat === "all" &&
      (roomsLoading || visibleRooms.length > 0) && (
        <section id="rooms" className="mb-10 scroll-mt-24 sm:mb-12">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-slate-400">
                Find your stay
              </p>
              <h2 className="mt-1 flex items-center gap-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                <BedDouble className="h-5 w-5" /> Rooms &amp;
                Accommodation
              </h2>
            </div>
            {!roomsLoading && (
              <span className="text-xs font-medium text-slate-400">
                {visibleRooms.length} options
              </span>
            )}
          </div>

          {roomsLoading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1].map((index) => (
                <div
                  key={index}
                  className="h-72 animate-pulse rounded-3xl bg-white/70"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {visibleRooms.map((room) => {
                const action = getRoomAction(room);
                return (
                  <Card
                    key={room.id}
                    className="group overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="relative h-48 overflow-hidden bg-slate-100 sm:h-52">
                      {room.images?.[0] ? (
                        <img
                          loading="lazy"
                          src={room.images[0]}
                          alt={room.name}
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-5xl">
                          🛏️
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-4 pt-12">
                        <p className="text-lg font-extrabold text-white drop-shadow">
                          {room.name}
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-white/75">
                          {room.type || "Room"}
                          {room.zone ? ` · ${room.zone}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 sm:p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        {Number(room.capacity) > 0 && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600">
                            <Users className="h-3.5 w-3.5" /> Up to{" "}
                            {room.capacity}{" "}
                            {Number(room.capacity) === 1
                              ? "guest"
                              : "guests"}
                          </span>
                        )}
                        {Array.isArray(room.amenities) &&
                          room.amenities.slice(0, 4).map((label) => (
                            <span
                              key={label}
                              className="rounded-full border border-slate-200 px-3 py-1.5 text-[10px] font-medium text-slate-500"
                            >
                              {label}
                            </span>
                          ))}
                      </div>
                      {room.description && (
                        <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-500">
                          {room.description}
                        </p>
                      )}
                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                        <div>
                          {Number(room.price) > 0 ? (
                            <p className="text-lg font-black text-slate-900">
                              {inr(room.price)}
                              <span className="ml-1 text-[10px] font-medium text-slate-400">
                                / night
                              </span>
                            </p>
                          ) : (
                            <p className="text-sm font-semibold text-slate-500">
                              Enquire for price
                            </p>
                          )}
                        </div>
                        <Button
                          size="sm"
                          asChild
                          className="h-10 rounded-xl px-4 font-bold shadow-sm"
                          style={{
                            backgroundColor: primaryColor,
                            color: readablePrimary,
                          }}
                        >
                          <a
                            href={action.href}
                            {...(action.external
                              ? {
                                  target: "_blank",
                                  rel: "noopener noreferrer",
                                }
                              : {})}
                          >
                            {action.label}
                            <ChevronRight className="ml-1 h-4 w-4" />
                          </a>
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )
  );
}
