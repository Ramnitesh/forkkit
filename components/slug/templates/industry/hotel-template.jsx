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
import { Button } from "@/components/ui/button";
import { resolveStayTimes } from "@/lib/business/business-hours";
import { CalendarDays, Sparkles } from "lucide-react";
import IndociaFooter from "@/components/slug/common/indocia-footer";
import { getGoogleMapsUrl, getTenantUrl } from "@/lib/business/navigation";
import { openExternalUrl, whatsappNumber as waNumber } from "@/lib/core/phone";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { useEntitlements } from "./shared/ui";
import { stayDate, stayNights } from "./shared/stay-dates";
import { useCartQty } from "./shared/cart-qty";
import GallerySection from "./hotel/gallery-section";
import PropertyNav from "./hotel/property-nav";
import PropertyInfo from "./hotel/property-info";
import AvailabilitySection from "./hotel/availability-section";
import RoomsSection from "./hotel/rooms-section";
import DiningSection from "./hotel/dining-section";
import AmenitiesSection from "./hotel/amenities-section";
import LocationSection from "./hotel/location-section";
import PoliciesSection from "./hotel/policies-section";
import ContactSection from "./hotel/contact-section";
import PropertyMenuSheet from "./hotel/property-menu-sheet";
import PhotoLightbox from "./hotel/photo-lightbox";
import HotelFoodMenuSheet from "./hotel/food-menu-sheet";
import { scrollToId } from "./hotel/hotel-helpers";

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
   * the resources API. Only what the owner saved is shown: with nothing saved,
   * the page makes no claim about the property's facilities.
   */
  const propertyAmenities = useMemo(() => {
    const saved = t.resourceSettings?.commonAmenities;

    return Array.isArray(saved)
      ? saved.map((label) => ({ icon: Sparkles, label }))
      : [];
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
    propertyAmenities.length && {
      id: "amenities",
      label: "Amenities & Facilities",
    },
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
      <GallerySection
        t={t}
        galleryImages={galleryImages}
        setLightboxOpen={setLightboxOpen}
      />

      {/* =====================================================
          STICKY PROPERTY SUB-NAV
      ===================================================== */}
      <PropertyNav
        t={t}
        sections={sections}
        menuProducts={menuProducts}
        setPropertyMenuOpen={setPropertyMenuOpen}
        setMenuSheetOpen={setMenuSheetOpen}
      />

      {/* =====================================================
          PROPERTY INFORMATION
      ===================================================== */}
      <PropertyInfo
        t={t}
        propertyRating={propertyRating}
        mapsUrl={mapsUrl}
        propertyAmenities={propertyAmenities}
      />

      {/* =====================================================
          AVAILABILITY SEARCH
      ===================================================== */}
      <AvailabilitySection
        t={t}
        checkIn={checkIn}
        checkOut={checkOut}
        guests={guests}
        roomsCount={roomsCount}
        setCheckIn={setCheckIn}
        setCheckOut={setCheckOut}
        setGuests={setGuests}
        setRoomsCount={setRoomsCount}
        scrollToRooms={scrollToRooms}
      />

      {/* =====================================================
          ROOMS
      ===================================================== */}
      <RoomsSection
        t={t}
        ent={ent}
        previewMode={previewMode}
        stayTimes={stayTimes}
        checkIn={checkIn}
        checkOut={checkOut}
        guests={guests}
        nights={nights}
        roomsCount={roomsCount}
        rooms={rooms}
        roomsLoading={roomsLoading}
        visibleRooms={visibleRooms}
        roomAvailability={roomAvailability}
        roomQuantities={roomQuantities}
        maxRoomUnits={maxRoomUnits}
        bumpRoomQuantity={bumpRoomQuantity}
        reserveRoom={reserveRoom}
      />

      {/* =====================================================
          FOOD MENU
      ===================================================== */}
      <DiningSection
        t={t}
        menuProducts={menuProducts}
        dietFilter={dietFilter}
        setDietFilter={setDietFilter}
        counts={counts}
        openMenu={openMenu}
        addMenu={addMenu}
        bumpMenu={bumpMenu}
        decrement={decrement}
        setMenuSheetOpen={setMenuSheetOpen}
      />

      {/* =====================================================
          AMENITIES
      ===================================================== */}
      {propertyAmenities.length > 0 && (
        <AmenitiesSection propertyAmenities={propertyAmenities} />
      )}

      {/* =====================================================
          LOCATION & DIRECTIONS
      ===================================================== */}
      <LocationSection
        t={t}
        mapsUrl={mapsUrl}
      />

      {/* =====================================================
          POLICIES
      ===================================================== */}
      <PoliciesSection stayTimes={stayTimes} />

      {/* =====================================================
          CONTACT
      ===================================================== */}
      <ContactSection
        slug={slug}
        t={t}
        ent={ent}
        previewMode={previewMode}
      />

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
      <PropertyMenuSheet
        t={t}
        sections={sections}
        menuProducts={menuProducts}
        propertyMenuOpen={propertyMenuOpen}
        setPropertyMenuOpen={setPropertyMenuOpen}
        setMenuSheetOpen={setMenuSheetOpen}
      />

      {/* =====================================================
          PHOTO LIGHTBOX
      ===================================================== */}
      <PhotoLightbox
        t={t}
        galleryImages={galleryImages}
        lightboxOpen={lightboxOpen}
        setLightboxOpen={setLightboxOpen}
      />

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
