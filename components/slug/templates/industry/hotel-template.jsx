"use client";

/* ============================================================
   HOTEL & STAY  (search-first, Booking.com-style)
   ============================================================

   The page body only: the shared chrome owns the store identity, cart
   and profile button. What lives here, top to bottom:

     sticky property sub-nav (desktop tabs / mobile menu sheet)
     property photo gallery + lightbox
     property information (name, location, rating, description)
     availability search (check-in / check-out / guests / rooms)
     available rooms (live per-night availability)
     food menu section + full-screen food menu sheet
     amenities, location & directions, policies, contact

   Stays block every night in [check-in, check-out). Rooms are bookable
   `resources` with a stock count; the food menu is the tenant's
   non-room products.
*/

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatTimeShort, resolveStayTimes } from "@/lib/business-hours";
import {
  CalendarDays,
  Car,
  Check,
  ChevronRight,
  Clock,
  Coffee,
  Images,
  MapPin,
  Menu,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Tv,
  Users,
  UtensilsCrossed,
  Waves,
  Wifi,
  X,
} from "lucide-react";
import IndociaFooter from "@/components/slug/indocia-footer";
import { useCart } from "@/lib/cart-store";
import { getGoogleMapsUrl, getTenantUrl } from "@/lib/navigation";
import { openExternalUrl, whatsappNumber as waNumber } from "@/lib/phone";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import {
  BookingButton,
  ContactCard,
  ProductCard,
  Rating,
  SectionHeading,
  UpgradeNotice,
  formatInr,
  useEntitlements,
} from "./shared/ui";
import { nextStayDate, stayDate, stayNights } from "./shared/stay-dates";
import { useCartQty } from "./shared/cart-qty";
import {
  LabelChips,
  ProductLabelMarker,
  filterByProductLabel,
} from "@/components/slug/common/product-label";

/* =========================================================
   CONSTANTS
========================================================= */

/*
 * Last-resort property amenities for stores that have not configured any
 * common amenities yet. Once the owner saves a list on the Resources page it
 * wins everywhere on this template.
 */
const PROPERTY_AMENITIES = [
  { icon: Wifi, label: "Free Wi-Fi" },
  { icon: Car, label: "Free parking" },
  { icon: UtensilsCrossed, label: "Restaurant" },
  { icon: Waves, label: "Swimming pool" },
  { icon: Snowflake, label: "Air conditioning" },
  { icon: Clock, label: "24×7 front desk" },
  { icon: Sparkles, label: "Daily housekeeping" },
  { icon: ShieldCheck, label: "CCTV security" },
];

function scrollToId(id) {
  if (typeof document === "undefined") return;

  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* =========================================================
   TEMPLATE
========================================================= */

export function HotelTemplate({
  data,
  slug,
  quickAdd,
  previewMode,
  dietFilter,
  setDietFilter,
}) {
  const t = data?.tenant || {};
  const categories = data?.categories || [];
  const products = data?.products || [];
  const ent = useEntitlements(t);

  /* One property-wide pair of times, configured in Business settings. */
  const stayTimes = useMemo(
    () => resolveStayTimes(t.businessHours),
    [t.businessHours],
  );

  /*
   * Common amenities are kept in tenant settings and merged into every room by
   * the resources API. If the owner has not configured a list yet, keep the
   * template's generic facilities so the section is not blank.
   */
  const propertyAmenities = useMemo(() => {
    const saved = t.resourceSettings?.commonAmenities;

    return Array.isArray(saved) && saved.length > 0
      ? saved.map((label) => ({ icon: Sparkles, label }))
      : PROPERTY_AMENITIES;
  }, [t.resourceSettings?.commonAmenities]);

  const { openProduct } = useStorefrontSession();

  /* Live cart counts drive the add → stepper swap on menu cards. */
  const { counts, decrement, increment } = useCartQty();

  /*
   * The mobile "Check availability" bar and the global cart bar both live at
   * the very bottom of the page. When the guest has food in the cart the cart
   * bar wins that slot, so this bar steps aside rather than stacking under it.
   */
  const cartItemCount = Object.values(counts).reduce(
    (sum, n) => sum + Number(n || 0),
    0,
  );

  const catById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories],
  );

  /* ---------------------------------------------------------------
     STAY DATES
  --------------------------------------------------------------- */

  const [checkIn, setCheckIn] = useState(() => stayDate(0));
  const [checkOut, setCheckOut] = useState(() => stayDate(1));
  const [guests, setGuests] = useState(2);
  const [roomsCount, setRoomsCount] = useState(1);

  const nights = useMemo(
    () => stayNights(checkIn, checkOut),
    [checkIn, checkOut],
  );

  /* ---------------------------------------------------------------
     ROOMS = bookable resources with a per-night price and stock count.
     Availability is live: it re-queries whenever the dates change and
     returns the remaining count per room type across the whole stay.
  --------------------------------------------------------------- */

  const [rooms, setRooms] = useState([]);
  const [roomAvailability, setRoomAvailability] = useState({});
  const [roomsLoading, setRoomsLoading] = useState(true);

  /*
   * How many units of each room type the guest wants. A room row can stand
   * for several identical rooms through `stockQty`, so the reserve link has
   * to carry a count and the booking page can price it accordingly.
   */
  const [roomQuantities, setRoomQuantities] = useState({});

  function maxRoomUnits(room, remaining) {
    const stock = Math.max(1, Number(room.stockQty || 1));

    return Math.max(
      1,
      Math.min(stock, remaining === null ? stock : Number(remaining) || 0),
    );
  }

  function bumpRoomQuantity(room, direction, remaining) {
    const cap = maxRoomUnits(room, remaining);

    setRoomQuantities((current) => ({
      ...current,
      [room.id]: Math.max(
        1,
        Math.min(cap, (current[room.id] || roomsCount) + direction),
      ),
    }));
  }

  useEffect(() => {
    if (!slug) return;

    let cancelled = false;

    fetch(`/api/tenant/${encodeURIComponent(slug)}/resources`)
      .then((response) => (response.ok ? response.json() : { resources: [] }))
      .then((result) => {
        if (!cancelled) setRooms(result?.resources || []);
      })
      .catch(() => {
        if (!cancelled) setRooms([]);
      })
      .finally(() => {
        if (!cancelled) setRoomsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!slug || nights < 1) {
      setRoomAvailability({});
      return;
    }

    let cancelled = false;

    fetch(
      `/api/booking/availability?tenantSlug=${encodeURIComponent(
        slug,
      )}&checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(
        checkOut,
      )}`,
    )
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (cancelled || !result || result.mode !== "stay") return;

        const map = {};

        for (const room of result.rooms || []) {
          map[room.id] = room;
        }

        setRoomAvailability(map);
      })
      .catch(() => {
        if (!cancelled) setRoomAvailability({});
      });

    return () => {
      cancelled = true;
    };
  }, [slug, checkIn, checkOut, nights]);

  /*
   * The Rooms filter is a request for N identical rooms, not a cosmetic
   * count. A room type only qualifies when its remaining stock can satisfy
   * that whole request; before availability resolves, its advertised
   * stockQty is the best available answer.
   */
  const visibleRooms = useMemo(
    () =>
      rooms.filter((room) => {
        const info = roomAvailability[room.id];
        const available =
          info && typeof info.remaining === "number"
            ? info.remaining
            : Math.max(1, Number(room.stockQty || 1) || 1);

        return available >= roomsCount;
      }),
    [rooms, roomAvailability, roomsCount],
  );

  /* ---------------------------------------------------------------
     FOOD MENU = non-room products. Rooms live in `resources`, so a
     legacy room/suite product must not show up as a dish.
  --------------------------------------------------------------- */

  const menuProducts = useMemo(
    () =>
      products
        .filter(
          (p) =>
            !/room|suite|stay|desk|cabin|studio|bed/i.test(
              catById[p.categoryId]?.name || p.cat || "",
            ),
        )
        .map((p) => ({
          ...p,
          cat: catById[p.categoryId]?.name || p.cat || "",
        })),
    [products, catById],
  );

  const menuCategories = useMemo(() => {
    const seen = new Map();

    for (const p of menuProducts) {
      if (p.categoryId && p.cat) seen.set(p.categoryId, p.cat);
    }

    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [menuProducts]);

  const openMenu = (p) => openProduct({ productId: p.id, catIcon: "🍽️" });

  const addMenu = (p) => {
    if (quickAdd) quickAdd(p, "🍽️");
    else openMenu(p);
  };

  /* Bump an existing line when possible; otherwise start one. */
  const bumpMenu = (p) => {
    if (!increment(p)) addMenu(p);
  };

  /* ---------------------------------------------------------------
     GALLERY

     The tenant banner leads; room and dish photos fill out the rest.
  --------------------------------------------------------------- */

  const galleryImages = useMemo(() => {
    const list = [];

    if (t.banner) list.push(t.banner);

    for (const room of rooms) {
      if (room.images?.[0]) list.push(room.images[0]);
    }

    for (const p of products) {
      if (p.images?.[0]) list.push(p.images[0]);
    }

    return [...new Set(list.filter(Boolean))].slice(0, 8);
  }, [t.banner, rooms, products]);

  const [lightboxOpen, setLightboxOpen] = useState(false);

  /* Overall rating, averaged from the dishes' own ratings (if any). */
  const propertyRating = useMemo(() => {
    const values = products
      .map((p) => Number(p.rating || 0))
      .filter((value) => value > 0);

    if (!values.length) return null;

    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }, [products]);

  /* ---------------------------------------------------------------
     SHEETS
  --------------------------------------------------------------- */

  const [propertyMenuOpen, setPropertyMenuOpen] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);

  /*
   * Reserve → the booking page with the room preselected. When bookings
   * aren't entitled the card degrades to a WhatsApp enquiry, both in
   * preview (the upgrade pitch) and on a free storefront.
   */
  const reserveRoom = (room, quantity = 1) => {
    const units = Math.max(1, Math.trunc(Number(quantity) || 1));

    if (!ent.bookings) {
      if (t.whatsappNumber) {
        openExternalUrl(
          `https://wa.me/${waNumber(t.whatsappNumber)}?text=${encodeURIComponent(
            `Hi ${t.name}, I'd like to enquire about "${room.name}" from ${checkIn} to ${checkOut} for ${guests} ${
              guests === 1 ? "guest" : "guests"
            } (${units} ${units === 1 ? "room" : "rooms"}).`,
          )}`,
        );

        return;
      }
    }

    /*
     * Carry the whole search into booking: the room stays selected, the
     * number of identical rooms is explicit, and none of the guest's picks
     * reset on the next page.
     */
    const params = new URLSearchParams({
      resourceId: room.id,
      quantity: String(units),
      resourceQuantities: `${room.id}:${units}`,
      checkIn,
      checkOut,
      guests: String(guests),
      rooms: String(Math.max(roomsCount, units)),
    });

    window.location.href = `${getTenantUrl(slug, "/booking")}?${params.toString()}`;
  };

  const scrollToRooms = (event) => {
    event?.preventDefault();
    scrollToId("rooms");
  };

  const sections = [
    { id: "overview", label: "Overview" },
    { id: "rooms", label: "Rooms & Accommodation" },
    menuProducts.length && { id: "dining", label: "Food Menu" },
    { id: "amenities", label: "Amenities & Facilities" },
    { id: "location", label: "Location & Directions" },
    { id: "policies", label: "Policies" },
    { id: "contact", label: "Contact" },
  ].filter(Boolean);

  const mapsUrl = getGoogleMapsUrl(t.name, t.address) || null;

  return (
    <main className="min-h-screen overflow-x-clip bg-stone-50 pb-24 text-slate-900 md:pb-0">
      {/* =====================================================
          GALLERY

          Full-bleed: the shared header overlays the storefront home,
          so the gallery sits under it as the page's lead image.
      ===================================================== */}
      <section id="overview" className="scroll-mt-40">
        <div className="w-full">
          {galleryImages.length >= 3 ? (
            <div className="grid gap-2 md:h-[440px] md:grid-cols-4 md:grid-rows-2">
              <GalleryTile
                image={galleryImages[0]}
                name={t.name}
                onOpen={() => setLightboxOpen(true)}
                className="md:col-span-2 md:row-span-2 aspect-[16/10] md:aspect-auto"
              />

              {galleryImages.slice(1, 5).map((image, index) => (
                <GalleryTile
                  key={index}
                  image={image}
                  name={t.name}
                  onOpen={() => setLightboxOpen(true)}
                  className="hidden md:block"
                />
              ))}
            </div>
          ) : (
            <GalleryTile
              image={galleryImages[0]}
              name={t.name}
              onOpen={() => setLightboxOpen(true)}
              className="aspect-[16/10] md:aspect-[16/6]"
            />
          )}

          <div className="mx-auto flex max-w-6xl justify-end px-4 pt-2 md:px-8">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLightboxOpen(true)}
            >
              <Images className="h-4 w-4" />
              View photos
            </Button>
          </div>
        </div>
      </section>

      {/* =====================================================
          STICKY PROPERTY SUB-NAV
      ===================================================== */}
      <div className="sticky top-14 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 md:px-8">
          <button
            type="button"
            onClick={() => setPropertyMenuOpen(true)}
            className="flex items-center gap-2 py-3 text-sm font-bold text-slate-700 md:hidden"
          >
            <Menu className="h-4 w-4" />
            Property menu
          </button>

          <nav className="hidden gap-6 overflow-x-auto md:flex">
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  scrollToId(section.id);
                }}
                className="shrink-0 border-b-2 border-transparent py-3 text-sm font-semibold text-slate-500 transition hover:border-slate-900 hover:text-slate-900"
              >
                {section.label}
              </a>
            ))}
          </nav>

          {menuProducts.length > 0 && (
            <button
              type="button"
              onClick={() => setMenuSheetOpen(true)}
              className="ml-auto hidden items-center gap-2 py-3 text-sm font-bold md:flex"
              style={{ color: t.primaryColor || "#1e293b" }}
            >
              <UtensilsCrossed className="h-4 w-4" />
              Food menu
            </button>
          )}
        </div>
      </div>

      {/* =====================================================
          PROPERTY INFORMATION
      ===================================================== */}
      <section className="mx-auto max-w-6xl px-4 py-4 md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-black text-slate-900 md:text-3xl">
            {t.name}
          </h1>

          {propertyRating && <Rating value={propertyRating} />}
        </div>

        {t.address && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 flex items-start gap-1.5 text-sm text-slate-500 hover:underline"
          >
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            {t.address}
          </a>
        )}

        {t.tagline && (
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
            {t.tagline}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {propertyAmenities.slice(0, 5).map((amenity) => (
            <span
              key={amenity.label}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
            >
              <Check className="h-3.5 w-3.5" />
              {amenity.label}
            </span>
          ))}
        </div>
      </section>

      {/* =====================================================
          AVAILABILITY SEARCH
      ===================================================== */}
      <section
        id="availability"
        className="scroll-mt-40 border-y border-slate-200 bg-white py-6"
      >
        <div className="mx-auto max-w-6xl px-4 md:px-8">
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

      {/* =====================================================
          ROOMS
      ===================================================== */}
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
            {visibleRooms.map((room, index) => {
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
                  key={room.id}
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
            })}
          </div>
        )}
      </section>

      {/* =====================================================
          FOOD MENU
      ===================================================== */}
      {menuProducts.length > 0 && (
        <section
          id="dining"
          className="scroll-mt-40 border-y border-slate-200 bg-white py-12"
        >
          <div className="mx-auto max-w-6xl px-4 md:px-8">
            <SectionHeading
              eyebrow="Dining"
              title="Food menu"
              action="View full menu"
              onAction={() => setMenuSheetOpen(true)}
            />

            <LabelChips
              t={t}
              value={dietFilter}
              onChange={setDietFilter}
              className="mb-4"
            />

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {filterByProductLabel(t, menuProducts, dietFilter)
                .slice(0, 8)
                .map((p) => (
                  <ProductCard
                    key={p.id}
                    p={p}
                    t={t}
                    cta="View"
                    onOpen={openMenu}
                    onAdd={addMenu}
                    emoji="🍽️"
                    qty={counts[p.id] || 0}
                    onIncrement={bumpMenu}
                    onDecrement={(product) => decrement(product.id)}
                  />
                ))}
            </div>

            <div className="mt-8 text-center">
              <Button
                type="button"
                size="lg"
                onClick={() => setMenuSheetOpen(true)}
                style={{
                  backgroundColor: t.primaryColor || "#1e293b",
                  color: "#fff",
                }}
              >
                <UtensilsCrossed className="h-5 w-5" />
                View full food menu
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================
          AMENITIES
      ===================================================== */}
      <section
        id="amenities"
        className="mx-auto max-w-6xl scroll-mt-40 px-4 py-12 md:px-8"
      >
        <SectionHeading eyebrow="Facilities" title="Amenities & facilities" />

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {propertyAmenities.map((amenity) => (
            <div
              key={amenity.label}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <amenity.icon className="h-5 w-5 text-slate-400" />
              <span className="text-sm font-semibold text-slate-700">
                {amenity.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================
          LOCATION & DIRECTIONS
      ===================================================== */}
      <section
        id="location"
        className="scroll-mt-40 border-y border-slate-200 bg-white py-12"
      >
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <SectionHeading eyebrow="Find us" title="Location & directions" />

          <div className="grid gap-6 md:grid-cols-2">
            <div>
              {t.address ? (
                <>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-2 text-sm leading-7 text-slate-600 hover:underline"
                  >
                    <MapPin className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                    {t.address}
                  </a>

                  {mapsUrl && (
                    <Button
                      asChild
                      variant="outline"
                      className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    >
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Get directions
                        <ChevronRight className="h-4 w-4" />
                      </a>
                    </Button>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500">
                  Address is being added. Ask us on WhatsApp for directions.
                </p>
              )}
            </div>

            {mapsUrl ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <iframe
                  title={`Map to ${t.name}`}
                  src={`${mapsUrl}&output=embed`}
                  className="h-56 w-full"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            ) : (
              <div className="grid h-56 place-items-center rounded-2xl border border-dashed border-slate-300 text-sm text-slate-400">
                Map coming soon
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =====================================================
          POLICIES
      ===================================================== */}
      <section
        id="policies"
        className="mx-auto max-w-6xl scroll-mt-40 px-4 py-12 md:px-8"
      >
        <SectionHeading eyebrow="Good to know" title="Policies" />

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              title: "Check-in",
              body: `From ${formatTimeShort(stayTimes.checkIn)}`,
              icon: Clock,
            },
            {
              title: "Check-out",
              body: `Until ${formatTimeShort(stayTimes.checkOut)}`,
              icon: Clock,
            },
            {
              title: "Cancellation",
              body: "Free up to 24 hours before check-in on most rooms",
              icon: ShieldCheck,
            },
          ].map((policy) => (
            <div
              key={policy.title}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <policy.icon className="h-5 w-5 text-slate-400" />
              <p className="mt-3 text-sm font-bold text-slate-900">
                {policy.title}
              </p>
              <p className="mt-1 text-xs leading-6 text-slate-500">
                {policy.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================
          CONTACT
      ===================================================== */}
      <section
        id="contact"
        className="scroll-mt-40 border-t border-slate-200 bg-white py-14"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-2 md:px-8">
          <div className="flex flex-col justify-center">
            <h2 className="text-2xl font-black text-slate-900 md:text-3xl">
              Reserve your stay
            </h2>

            <p className="mt-2 text-sm leading-7 text-slate-500">
              Prefer to talk it through? Call or message us and we&apos;ll help
              you pick the right room.
            </p>

            <div className="mt-5">
              <BookingButton
                slug={slug}
                t={t}
                ent={ent}
                previewMode={previewMode}
                label="Check availability"
              />
            </div>
          </div>

          <ContactCard t={t} />
        </div>
      </section>

      <IndociaFooter primaryColor={t.primaryColor} />

      {/* =====================================================
          STICKY MOBILE ACTION

          Yields the bottom slot to the global cart bar when the
          guest has something in their food cart.
      ===================================================== */}
      {cartItemCount === 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] md:hidden">
          <Button
            type="button"
            className="h-11 w-full text-sm font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={scrollToRooms}
          >
            <CalendarDays className="h-4 w-4" />
            Check availability
          </Button>
        </div>
      )}

      {/* =====================================================
          PROPERTY MENU (mobile)
      ===================================================== */}
      <Sheet open={propertyMenuOpen} onOpenChange={setPropertyMenuOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col overflow-y-auto sm:max-w-sm"
        >
          <SheetTitle className="text-base font-bold">Property menu</SheetTitle>

          <SheetDescription className="sr-only">
            Jump to a section of {t.name}
          </SheetDescription>

          <div className="mt-4 flex flex-col">
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => {
                  setPropertyMenuOpen(false);
                  setTimeout(() => scrollToId(section.id), 120);
                }}
                className="flex items-center justify-between border-b border-slate-100 py-3.5 text-left text-sm font-semibold text-slate-700"
              >
                {section.label}
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>
            ))}
          </div>

          {menuProducts.length > 0 && (
            <Button
              type="button"
              className="mt-5 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => {
                setPropertyMenuOpen(false);
                setMenuSheetOpen(true);
              }}
              style={{
                backgroundColor: t.primaryColor || "#1e293b",
                color: "#fff",
              }}
            >
              <UtensilsCrossed className="h-4 w-4" />
              View food menu
            </Button>
          )}
        </SheetContent>
      </Sheet>

      {/* =====================================================
          PHOTO LIGHTBOX
      ===================================================== */}
      <Sheet open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <SheetContent
          side="bottom"
          hideClose
          className="h-[100dvh] max-h-[100dvh] overflow-y-auto bg-slate-950 p-0"
        >
          <SheetTitle className="sr-only">Property photos</SheetTitle>

          <SheetDescription className="sr-only">
            All photos of {t.name}
          </SheetDescription>

          <div className="sticky top-0 z-10 flex items-center justify-between bg-slate-950/90 px-4 py-3 backdrop-blur">
            <p className="text-sm font-bold text-white">
              Photos · {galleryImages.length}
            </p>

            <SheetClose asChild>
              <button
                type="button"
                aria-label="Close photos"
                className="grid h-9 w-9 place-items-center rounded-full /10 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              >
                <X className="h-4 w-4" />
              </button>
            </SheetClose>
          </div>

          <div className="space-y-3 p-4">
            {galleryImages.map((image, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={index}
                src={image}
                alt={`${t.name} ${index + 1}`}
                className="w-full rounded-2xl object-cover"
              />
            ))}
          </div>
        </SheetContent>
      </Sheet>

      {/* =====================================================
          FOOD MENU SHEET
      ===================================================== */}
      <HotelFoodMenuSheet
        open={menuSheetOpen}
        onOpenChange={setMenuSheetOpen}
        slug={slug}
        tenant={t}
        categories={menuCategories}
        products={menuProducts}
        labelFilter={dietFilter}
        onLabelFilterChange={setDietFilter}
        onAdd={addMenu}
        onOpen={openMenu}
        counts={counts}
        onIncrement={bumpMenu}
        onDecrement={decrement}
      />
    </main>
  );
}

/* =========================================================
   STAY SEARCH
========================================================= */

function StaySearch({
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

/* =========================================================
   GALLERY TILE
========================================================= */

function GalleryTile({ image, name, onOpen, className = "" }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`relative block w-full overflow-hidden rounded-2xl ${className} bg-primary text-primary-foreground hover:bg-primary/90`}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt={name}
          className="h-full w-full object-cover transition duration-500 hover:scale-105"
        />
      ) : (
        <div className="grid h-full w-full place-items-center text-4xl">🏨</div>
      )}
    </button>
  );
}

/* =========================================================
   FOOD MENU SHEET
========================================================= */

function HotelFoodMenuSheet({
  open,
  onOpenChange,
  slug,
  tenant,
  categories,
  products,
  labelFilter,
  onLabelFilterChange,
  onAdd,
  onOpen,
  counts,
  onIncrement,
  onDecrement,
}) {
  const { items } = useCart();

  const [q, setQ] = useState("");
  const [activeCat, setActiveCat] = useState("all");

  const filtered = useMemo(() => {
    let list = filterByProductLabel(tenant, products, labelFilter);

    if (activeCat !== "all") {
      list = list.filter((p) => p.categoryId === activeCat);
    }

    const term = q.trim().toLowerCase();

    if (term) {
      list = list.filter((p) =>
        `${p.name || ""} ${p.description || ""}`.toLowerCase().includes(term),
      );
    }

    return list;
  }, [products, activeCat, q, labelFilter, tenant]);

  const cartCount = items.reduce((sum, item) => sum + Number(item.qty || 0), 0);

  const cartTotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        className="flex h-[100dvh] max-h-[100dvh] flex-col gap-0 p-0"
      >
        <div
          className="flex items-center justify-between px-4 py-3 text-white"
          style={{ backgroundColor: tenant.primaryColor || "#1e293b" }}
        >
          <div>
            <SheetTitle className="text-sm font-black text-white">
              {tenant.name}
            </SheetTitle>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">
              Food menu
            </p>
          </div>

          <SheetClose asChild>
            <button
              type="button"
              aria-label="Close food menu"
              className="grid h-9 w-9 place-items-center rounded-full /15 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              <X className="h-4 w-4" />
            </button>
          </SheetClose>
        </div>

        <SheetDescription className="sr-only">
          Browse and add dishes from {tenant.name}
        </SheetDescription>

        <div className="border-b border-slate-200 bg-white px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search food items..."
              className="h-10 rounded-full pl-9"
            />
          </div>

          <LabelChips
            t={tenant}
            value={labelFilter}
            onChange={onLabelFilterChange}
            className="mt-3"
          />

          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <MenuChip
              active={activeCat === "all"}
              onClick={() => setActiveCat("all")}
            >
              All
            </MenuChip>

            {categories.map((category) => (
              <MenuChip
                key={category.id}
                active={activeCat === category.id}
                onClick={() => setActiveCat(category.id)}
              >
                {category.name}
              </MenuChip>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-stone-50 px-4 py-4">
          {filtered.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-500">
              No dishes match your search.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filtered.map((p) => (
                <MenuCard
                  key={p.id}
                  product={p}
                  tenant={tenant}
                  qty={counts?.[p.id] || 0}
                  onAdd={onAdd}
                  onIncrement={onIncrement}
                  onDecrement={(product) => onDecrement(product.id)}
                  onOpen={onOpen}
                />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
          <Button
            asChild
            className="h-11 w-full text-sm font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <a href={getTenantUrl(slug, "/cart")}>
              {cartCount > 0
                ? `View cart · ${cartCount} item${
                    cartCount === 1 ? "" : "s"
                  } · ${formatInr(cartTotal)}`
                : "View cart"}
            </a>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MenuChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
        active
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }`}
    >
      {children}
    </button>
  );
}

function MenuCard({
  product,
  tenant,
  qty = 0,
  onAdd,
  onIncrement,
  onDecrement,
  onOpen,
}) {
  const price = product.discountPrice || product.price;

  const tracked = product.stockQty !== null && product.stockQty !== undefined;

  const soldOut = tracked && Number(product.stockQty) <= 0;

  return (
    <div className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-2.5">
      <button
        type="button"
        onClick={() => onOpen(product)}
        className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100 p-1"
        aria-label={`View ${product.name}`}
      >
        {product.images?.[0] ? (
          <img
            src={product.images[0]}
            alt={product.name}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-2xl">
            🍽️
          </span>
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="text-left"
        >
          <p className="line-clamp-1 text-sm font-bold text-slate-900">
            {product.name}
          </p>

          {product.description && (
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-slate-500">
              {product.description}
            </p>
          )}
        </button>

        <ProductLabelMarker
          t={tenant}
          value={product.diet}
          className="mt-1 w-fit"
        />

        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="text-sm font-black text-slate-900">
            {formatInr(price)}
          </span>

          {soldOut ? (
            <span className="text-[10px] font-bold uppercase text-rose-500">
              Out of stock
            </span>
          ) : qty > 0 ? (
            <div className="flex items-center rounded-full border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => onDecrement(product)}
                aria-label={`Remove one ${product.name}`}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
              >
                <Minus className="h-4 w-4" />
              </button>

              <span className="min-w-[1.25rem] text-center text-sm font-bold text-slate-900">
                {qty}
              </span>

              <button
                type="button"
                onClick={() => onIncrement(product)}
                aria-label={`Add one ${product.name}`}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-[10px] font-bold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => onAdd(product)}
            >
              ADD
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
