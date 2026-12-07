"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";

import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Users,
  Phone,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShoppingBag,
} from "lucide-react";

import { toast } from "sonner";
import { getTenantUrl } from "@/lib/navigation";
import { toDisplayName } from "@/lib/display-name";
import { resolveTeamSettings } from "@/lib/team-settings";
import {
  customerKey,
  getStoredCustomer,
  tokenKey,
  writeStoredOrderSuccess,
} from "@/lib/customer-session";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";
import { openExternalUrl } from "@/lib/phone";
import { PhoneInput } from "@/components/ui/phone-input";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import {
  getDayShifts,
  WEEK_DAYS,
  getDayKey,
  resolveStayTimes,
} from "@/lib/business-hours";
import { ProductLabelMarker } from "@/components/slug/common/product-label";
import { buildProductSelection } from "@/lib/product-options";
import { usesVariantCombinations } from "@/lib/variant-combinations";
import {
  estimateMembershipDiscount,
  getMembershipBlocker,
  isCustomerLinked as computeCustomerLinked,
  maskPhone,
  normalizePhone,
} from "@/lib/booking-membership";

function timeToMinutes(time) {
  if (!time) return 0;

  const [hours, minutes] = time.split(":").map(Number);

  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0",
  )}`;
}

function formatTime(time) {
  if (!time) return "";

  const [hours, minutes] = time.split(":").map(Number);

  const date = new Date();

  date.setHours(hours, minutes, 0, 0);

  return date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateString) {
  if (!dateString) return null;

  return new Date(`${dateString}T00:00:00`);
}

function parseStayDate(value) {
  const text = String(value || "");

  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function parsePositiveInt(value) {
  const number = Number(value);

  return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
}

/*
 * `?resourceQuantities=room-a:2,room-b:1` comes from room cards that already
 * know how many units the guest wants. A plain `?quantity=2` applies that
 * count to every linked resource id.
 */
function parseResourceQuantities(rawValue, ids, fallback = 1) {
  const parsed = {};

  for (const part of String(rawValue || "").split(",")) {
    const separator = part.lastIndexOf(":");

    if (separator < 1) continue;

    const id = part.slice(0, separator).trim();
    const quantity = parsePositiveInt(part.slice(separator + 1));

    if (id && quantity) parsed[id] = quantity;
  }

  for (const id of ids) {
    if (!parsed[id]) parsed[id] = fallback;
  }

  return parsed;
}

/* Canonical `{ [resourceId]: quantity }`, dropping zero/negative entries. */
function normalizeQuantityMap(value) {
  const map = {};

  const add = (rawId, rawQuantity) => {
    const id = String(rawId || "").trim();
    const quantity = parsePositiveInt(rawQuantity);

    if (id && quantity) map[id] = quantity;
  };

  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === "object") {
        add(item.id || item.resourceId, item.quantity ?? item.qty ?? 1);
      } else {
        add(item, 1);
      }
    }
  } else if (value && typeof value === "object") {
    for (const [id, quantity] of Object.entries(value)) add(id, quantity);
  }

  return map;
}

function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;

  const nights =
    (parseLocalDate(checkOut).getTime() - parseLocalDate(checkIn).getTime()) /
    86400000;

  return Number.isFinite(nights) && nights > 0 ? Math.round(nights) : 0;
}

function formatDateNumber(dateString) {
  const date = parseLocalDate(dateString);

  return date ? date.getDate() : "";
}

function formatDateMonth(dateString) {
  const date = parseLocalDate(dateString);

  if (!date) return "";

  return date.toLocaleDateString("en-IN", {
    month: "short",
  });
}

function formatDateWeekday(dateString) {
  const date = parseLocalDate(dateString);

  if (!date) return "";

  return date.toLocaleDateString("en-IN", {
    weekday: "short",
  });
}

function getDateLabel(dateString) {
  const today = getLocalDateString();

  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);

  const tomorrow = getLocalDateString(tomorrowDate);

  if (dateString === today) return "Today";
  if (dateString === tomorrow) return "Tomorrow";

  return formatDateWeekday(dateString);
}

function getBookingDates(days = 30) {
  const dates = [];
  const today = new Date();

  for (let i = 0; i < days; i++) {
    const date = new Date(today);

    date.setDate(today.getDate() + i);

    dates.push(getLocalDateString(date));
  }

  return dates;
}

function getTimeSlotGroup(time) {
  const minutes = timeToMinutes(time);

  if (minutes < 12 * 60) return "Morning";
  if (minutes < 17 * 60) return "Afternoon";

  return "Evening";
}

function getMonthDays(date) {
  const year = date.getFullYear();
  const month = date.getMonth();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  const daysInMonth = lastDay.getDate();

  // Monday = 0, Sunday = 6
  const firstDayIndex = (firstDay.getDay() + 6) % 7;

  const days = [];

  for (let i = 0; i < firstDayIndex; i++) {
    days.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    days.push(new Date(year, month, day));
  }

  return days;
}

function formatMonthYear(date) {
  return date.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

const PERIODS = [
  {
    id: "Morning",
    label: "Morning",
    subLabel: "Before 12 PM",
  },
  {
    id: "Afternoon",
    label: "Afternoon",
    subLabel: "12 PM – 5 PM",
  },
  {
    id: "Evening",
    label: "Evening",
    subLabel: "After 5 PM",
  },
];

const bookingConfigs = {
  restaurant: {
    title: "Book a Table",
    subtitle: "Reserve your table in advance",
    bookingType: "table",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
  },

  // bakery and cafe
  bakery: {
    title: "Reserve a Spot",
    subtitle: "Reserve your spot in advance",
    bookingType: "spot",
    guestsLabel: "People",
    showGuests: true,
    showAddress: false,
  },

  cafe: {
    title: "Reserve a Spot",
    subtitle: "Reserve your spot in advance",
    bookingType: "spot",
    guestsLabel: "People",
    showGuests: true,
    showAddress: false,
  },

  // salon and spa
  salon: {
    title: "Book an Appointment",
    subtitle: "Choose a convenient time for your appointment",
    bookingType: "appointment",
    guestsLabel: "People",
    showGuests: false,
    showAddress: false,
  },

  // tiffin and thali
  tiffin: {
    title: "Book Delivery",
    subtitle: "Choose your preferred delivery time",
    bookingType: "delivery",
    guestsLabel: "People",
    showGuests: false,
    showAddress: true,
  },

  cloud_kitchen: {
    title: "Book Delivery",
    subtitle: "Choose your preferred delivery time",
    bookingType: "delivery",
    guestsLabel: "People",
    showGuests: false,
    showAddress: true,
  },

  /*
   * Hotel & guest house: a multi-night stay (not a slot). `stay: true`
   * switches the form from a date + time grid to a check-in/check-out
   * range plus room selection, and the server blocks the chosen room for
   * every night in the range.
   */
  hotel: {
    title: "Book Your Stay",
    subtitle: "Check availability and reserve a room",
    bookingType: "room",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
    stay: true,
  },

  guest_house: {
    title: "Book Your Stay",
    subtitle: "Check availability and reserve a room",
    bookingType: "room",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
    stay: true,
  },

  resort: {
    title: "Book Your Stay",
    subtitle: "Check availability and reserve a room",
    bookingType: "room",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
    stay: true,
  },
};

export default function BookingPage({ data }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  /*
   * The gate in front of the submit button, and the one owner of the stored
   * link - `openSoftLogin` because the session it hands back arrives as a
   * callback argument (the token has to reach `submitBooking` in the same tick,
   * and state does not get there in time), and `signOut` so unlinking here
   * empties the avatar in the corner too.
   */
  const { openSoftLogin, signOut } = useStorefrontSession();

  const t = data?.tenant || {};

  /* Off unless Team & Staff explicitly switched it on. */
  const showStaffPreference = resolveTeamSettings(t).showStaffPreference;

  const template = t.template || "restaurant";

  const config = bookingConfigs[template] || bookingConfigs.restaurant;

  const slug = t.slug || data?.slug || "";

  const serviceId = searchParams.get("serviceId");

  /*
   * Hotel search values travel in the URL from the room cards. They are the
   * authoritative starting point for a stay: a guest who searched for two
   * rooms for four guests must not land on a form that silently resets to one
   * room for two.
   */
  const requestedCheckIn = parseStayDate(searchParams.get("checkIn"));
  const requestedCheckOut = parseStayDate(searchParams.get("checkOut"));
  const requestedGuests = parsePositiveInt(searchParams.get("guests"));
  const requestedRooms = parsePositiveInt(
    searchParams.get("rooms") || searchParams.get("roomsCount"),
  );

  /*
   * How many rooms the hotel search asked for. This only filters the room
   * list; the booking form does not render a second room-count control.
   */
  const roomsFilter = requestedRooms || 1;
  const requestedRoomIds = [
    ...new Set(
      [
        searchParams.get("resourceId"),
        ...(searchParams.get("resourceIds") || "").split(","),
      ]
        .map((value) => String(value || "").trim())
        .filter(Boolean),
    ),
  ];
  const requestedRoomIdsKey = requestedRoomIds.join(",");

  const requestedRoomQuantities = useMemo(
    () =>
      parseResourceQuantities(
        searchParams.get("resourceQuantities"),
        requestedRoomIds,
        parsePositiveInt(
          searchParams.get("quantity") || searchParams.get("resourceQuantity"),
        ) || 1,
      ),
    [requestedRoomIdsKey, searchParams],
  );

  const stayTimes = useMemo(
    () => resolveStayTimes(t.businessHours),
    [t.businessHours],
  );

  const selectedService = useMemo(() => {
    if (!serviceId) return null;

    return (
      (data?.products || []).find(
        (product) => String(product.id) === String(serviceId),
      ) || null
    );
  }, [data?.products, serviceId]);

  const bookingDates = useMemo(() => getBookingDates(30), []);

  const today = getLocalDateString();

  const [dateWindowStart, setDateWindowStart] = useState(0);

  const [placing, setPlacing] = useState(false);

  /*
   * Latched the moment the booking exists, and never cleared.
   *
   * This is what switches off the "save my incomplete form" effect. Checking
   * `placing` would not do: the effect that wipes the stored form runs while
   * `placing` is still true, so the very next render - the one that clears it
   * - would write the same form straight back and hand the customer's next
   * visit a booking that already happened.
   */
  const [placed, setPlaced] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  /*
   * Has the server asked for a name?
   *
   * The name is a label on the phone, and a label the salon already holds
   * should never be typed twice - worse, typing it files the booking under a
   * spelling the account doesn't use. So it isn't asked for up front: the
   * phone is submitted on its own, and /api/booking either takes the name
   * from the account or answers 400 `name_required`, which is the only thing
   * that reveals the field.
   *
   * There is deliberately no client-side check for whether the number is on
   * file. That question was asked here before, and asking it made the form
   * announce "we already have your details" to anyone who typed a number -
   * including someone who simply mistyped and landed on a real customer. The
   * phone is not a credential, so the form has nothing to say about it until
   * the number is proved.
   */
  const [nameAsked, setNameAsked] = useState(false);

  const [date, setDate] = useState(() => {
    if (requestedCheckIn && requestedCheckIn >= today) return requestedCheckIn;
    return today;
  });
  const [time, setTime] = useState("");

  /*
   * Check-out date for a stay (hotel/guest house). Only used when
   * `config.stay`; defaults to the night after check-in, or to the date the
   * hotel search actually picked.
   */
  const [checkOut, setCheckOut] = useState(() => {
    if (requestedCheckOut && requestedCheckOut > (requestedCheckIn || today)) {
      return requestedCheckOut;
    }

    const next = new Date(`${requestedCheckIn || today}T00:00:00`);
    next.setDate(next.getDate() + 1);
    return getLocalDateString(next);
  });

  const [guests, setGuests] = useState(() => String(requestedGuests || 2));

  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  /*
   * Chosen option index per variant, keyed by variant id (or its index).
   * The first option is the default, matching the base service price.
   */
  const [variantIdx, setVariantIdx] = useState({});

  /*
   * Ticked add-ons, keyed by add-on id (or its index). A set of booleans
   * rather than a list, because the same add-on is either on the booking
   * or not - and a service can be booked with none.
   */
  const [selectedAddons, setSelectedAddons] = useState({});

  const [formLoaded, setFormLoaded] = useState(false);

  const [activePeriod, setActivePeriod] = useState("Morning");

  const [showMoreTimes, setShowMoreTimes] = useState(false);
  const [timeConfirmed, setTimeConfirmed] = useState(false);

  // Custom calendar
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const initialDate = new Date();

    return new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  });

  const [bookedSlots, setBookedSlots] = useState([]);

  /*
   * "HH:MM" -> { booked, capacity, remaining, available }. A tenant with
   * N tables keeps every slot open until all N are taken, so the UI needs
   * the count ("2 tables left"), not just a taken/free flag.
   */
  const [slotAvailability, setSlotAvailability] = useState({});

  /*
   * Per-resource unit counts for the selected date, keyed by resource id:
   * `{ [id]: { stockQty, booked, remaining, available } }`. Used to cap the
   * quantity steppers without letting a guest reserve more units than exist.
   */
  const [resourceAvailability, setResourceAvailability] = useState({});

  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  /*
   * Stay availability, keyed by resource id:
   * `{ [resourceId]: { stockQty, booked, remaining, available } }`.
   * Populated only in stay mode (hotel/guest house).
   */
  const [roomAvailability, setRoomAvailability] = useState({});

  /*
   * Room types advertised on the storefront arrive as `?room=` (a resource
   * id), so "Reserve" on a room card lands here with that room selected.
   */
  const requestedRoomId =
    searchParams.get("resourceId") ||
    searchParams.get("room") ||
    requestedRoomIds[0] ||
    "";

  /*
   * Bookable resources (tables/rooms/beds). Loaded once; the customer
   * optionally picks one - availability then scopes to that single
   * resource, and the effect below clears a chosen time the new pick
   * just closed.
   *
   * Stays can select several rooms. `selectedResourceIds` is the full list;
   * `selectedResourceId` stays the first/primary one for every legacy reader.
   */
  const [resources, setResources] = useState([]);
  const [selectedResourceId, setSelectedResourceId] = useState(
    () => requestedRoomId || "",
  );
  const [selectedResourceIds, setSelectedResourceIds] = useState(() =>
    requestedRoomId ? [requestedRoomId] : [],
  );

  /*
   * Units claimed per resource. One resource row can represent several
   * identical rooms/tables/chairs through `stockQty`, so ids alone are not
   * enough to price or reserve the booking correctly.
   */
  const [selectedResourceQuantities, setSelectedResourceQuantities] = useState(
    () => ({ ...requestedRoomQuantities }),
  );

  const applyResourceSelection = useCallback((selection) => {
    const next = normalizeQuantityMap(selection);

    setSelectedResourceQuantities(next);

    const ids = Object.keys(next);

    setSelectedResourceIds(ids);
    setSelectedResourceId(ids[0] || "");

    return ids;
  }, []);

  /*
   * Arriving from a room card shows only the rooms the guest already picked,
   * with an explicit "Add another room" action rather than a wall of rooms.
   */
  const [showAllRooms, setShowAllRooms] = useState(() => !requestedRoomId);

  const resourceNoun = resources[0]?.type === "table" ? "table" : "space";

  /*
   * One price line for the whole stay: every selected room, for every night.
   * The API re-derives the same total from the resource ids and dates, so this
   * is only what the guest sees in the payment summary.
   */
  const stayNights = config.stay ? nightsBetween(date, checkOut) : 0;

  const stayRooms = useMemo(
    () =>
      selectedResourceIds
        .map((id) => {
          const resource = resources.find((item) => item.id === id);

          return resource
            ? { ...resource, quantity: selectedResourceQuantities[id] || 1 }
            : null;
        })
        .filter(Boolean),
    [resources, selectedResourceIds, selectedResourceQuantities],
  );

  const selectedResourceUnits = selectedResourceIds.reduce(
    (sum, id) => sum + (selectedResourceQuantities[id] || 1),
    0,
  );

  const stayTotal = stayRooms.reduce(
    (sum, room) =>
      sum +
      Math.max(0, Number(room.price || 0) || 0) *
        Math.max(1, stayNights) *
        room.quantity,
    0,
  );

  /*
   * The Rooms value that arrived from the hotel search is a filter, not a
   * second quantity control. Only room types that can satisfy that many
   * units are offered; the per-room steppers remain the only room count on
   * this page.
   */
  const visibleStayResources = useMemo(
    () =>
      resources.filter((resource) => {
        const info = roomAvailability[resource.id];
        const available =
          info && typeof info.remaining === "number"
            ? info.remaining
            : Math.max(1, Number(resource.stockQty || 1) || 1);

        return available >= roomsFilter;
      }),
    [resources, roomAvailability, roomsFilter],
  );

  /*
   * Staff preference: the customer can request a specific team member
   * when the business has staff. Optional - "Any" keeps the old flow.
   */
  const [staffList, setStaffList] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState("");

  /*
   * Logged-in customer (optional) - enables the wallet payment option
   * and the membership discount line in the booking summary.
   *
   * The link is only honoured while the form phone still matches the
   * linked account, because /api/booking resolves the membership by the
   * *submitted phone* (ensureCustomerRecord) - only the wallet needs the
   * JWT. See `isCustomerLinked` below.
   */
  const [customerAuth, setCustomerAuth] = useState(null);

  const [wallet, setWallet] = useState(null);

  const [useWallet, setUseWallet] = useState(false);

  const [useMembership, setUseMembership] = useState(false);

  const [myMembership, setMyMembership] = useState(null);

  /*
   * The wallet + membership fetches settle after first paint. Rendering
   * before they land makes the summary flash in and out, so hold it back
   * until we know whether there is anything to show.
   */
  const [customerAuthResolved, setCustomerAuthResolved] = useState(false);

  /*
   * Reset the variant and add-on picks whenever the selected service changes.
   *
   * The form survives a trip back to the services page, so the options
   * chosen for the previous service must not follow the new one - a
   * "Medium · +₹300" choice left over from another service would price and
   * describe the wrong booking. Selecting a service starts it on its first
   * option, which is also the base price, and with no add-ons ticked.
   */
  useEffect(() => {
    const initial = {};

    (selectedService?.variants || []).forEach((variant, index) => {
      initial[variant.id || `variant-${index}`] = 0;
    });

    setVariantIdx(initial);
    setSelectedAddons({});
  }, [selectedService]);

  const storageKey = `indocia-booking-form-${slug}`;

  useEffect(() => {
    if (!slug || !date || config.stay) return;

    let cancelled = false;

    async function loadAvailability() {
      setAvailabilityLoading(true);

      try {
        const response = await fetch(
          `/api/booking/availability?tenantSlug=${encodeURIComponent(
            slug,
          )}&date=${encodeURIComponent(date)}${
            selectedResourceId
              ? `&resourceId=${encodeURIComponent(selectedResourceId)}`
              : ""
          }`,
          {
            method: "GET",
            cache: "no-store",
          },
        );

        const text = await response.text();

        let result = {};

        if (text) {
          try {
            result = JSON.parse(text);
          } catch (parseError) {
            console.error("Availability API returned invalid JSON:", text);

            throw new Error(
              `Availability API returned invalid response (${response.status})`,
            );
          }
        }

        if (!response.ok) {
          throw new Error(
            result?.error ||
              result?.message ||
              `Unable to load availability (${response.status})`,
          );
        }

        if (!cancelled) {
          setBookedSlots(result?.bookedSlots || []);

          setSlotAvailability(result?.slotAvailability || {});

          setResourceAvailability(result?.resourceAvailability || {});
        }
      } catch (error) {
        console.error("Availability loading error:", error);

        if (!cancelled) {
          setBookedSlots([]);

          setSlotAvailability({});

          setResourceAvailability({});
        }
      } finally {
        if (!cancelled) {
          setAvailabilityLoading(false);
        }
      }
    }

    loadAvailability();

    return () => {
      cancelled = true;
    };
  }, [slug, date, selectedResourceId]);

  /*
   * Stay availability (hotel/guest house). Re-queries when the dates
   * change, returning the remaining count per room type across the whole
   * [check-in, check-out) range.
   */
  useEffect(() => {
    if (!slug || !config.stay || !date || !checkOut) return;

    if (checkOut <= date) {
      setRoomAvailability({});
      return;
    }

    let cancelled = false;

    async function loadStayAvailability() {
      setAvailabilityLoading(true);

      try {
        const response = await fetch(
          `/api/booking/availability?tenantSlug=${encodeURIComponent(
            slug,
          )}&checkIn=${encodeURIComponent(date)}&checkOut=${encodeURIComponent(
            checkOut,
          )}`,
          { cache: "no-store" },
        );

        const result = await response.json().catch(() => ({}));

        if (!cancelled && response.ok && result?.mode === "stay") {
          const map = {};

          for (const room of result.rooms || []) {
            map[room.id] = {
              stockQty: room.stockQty,
              booked: room.booked,
              remaining: room.remaining,
              available: room.available,
            };
          }

          setRoomAvailability(map);
        }
      } catch (error) {
        console.error("Stay availability loading error:", error);

        if (!cancelled) setRoomAvailability({});
      } finally {
        if (!cancelled) setAvailabilityLoading(false);
      }
    }

    loadStayAvailability();

    return () => {
      cancelled = true;
    };
  }, [slug, config.stay, date, checkOut]);

  /*
   * Preselect the rooms a storefront card linked to (`?resourceId=`).
   * Also re-syncs when the same page is navigated to with a new search, so a
   * second room card does not keep the first card's selection.
   */
  useEffect(() => {
    if (!config.stay || !requestedRoomId || resources.length === 0) return;

    const linked = requestedRoomIds.filter((id) =>
      resources.some((resource) => resource.id === id),
    );

    if (linked.length === 0) return;

    applyResourceSelection(
      Object.fromEntries(
        linked.map((id) => [id, requestedRoomQuantities[id] || 1]),
      ),
    );
    setShowAllRooms(false);
  }, [
    applyResourceSelection,
    config.stay,
    requestedRoomId,
    requestedRoomIdsKey,
    requestedRoomQuantities,
    resources,
  ]);

  /*
   * Apply the hotel search filters when they arrive as query params. The
   * initial state already handles the first render; this covers a client-side
   * navigation from another room card on the same booking route.
   */
  useEffect(() => {
    if (!config.stay) return;

    if (requestedCheckIn && requestedCheckIn >= today) {
      setDate(requestedCheckIn);
    }

    if (
      requestedCheckOut &&
      (!requestedCheckIn || requestedCheckOut > requestedCheckIn)
    ) {
      setCheckOut(requestedCheckOut);
    }

    if (requestedGuests) setGuests(String(requestedGuests));
  }, [
    config.stay,
    requestedCheckIn,
    requestedCheckOut,
    requestedGuests,
    today,
  ]);

  /*
   * Load bookable resources for this store (empty when the business
   * has none - the picker simply doesn't render).
   */
  useEffect(() => {
    if (!slug) return;

    let cancelled = false;

    fetch(`/api/tenant/${encodeURIComponent(slug)}/resources`)
      .then((r) => (r.ok ? r.json() : { resources: [] }))
      .then((result) => {
        if (!cancelled) {
          setResources(result?.resources || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResources([]);
        }
      });
    /*
     * Staff for the "choose your expert" picker. No request at all while the
     * Team & Staff switch is off, so a hidden picker cannot leak staff names.
     */
    if (showStaffPreference) {
      fetch(`/api/tenant/${encodeURIComponent(slug)}/staff`)
        .then((r) => (r.ok ? r.json() : { staff: [] }))
        .then((result) => {
          if (!cancelled) {
            setStaffList(result?.staff || []);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setStaffList([]);
          }
        });
    } else {
      setStaffList([]);
      setSelectedStaffId("");
    }

    return () => {
      cancelled = true;
    };
  }, [slug, showStaffPreference]);

  /*
   * Wallet balance and active membership for the summary below. Display only -
   * /api/booking re-computes and enforces the scope-aware discount and the
   * wallet debit cap authoritatively.
   *
   * Both calls are needed before the summary can be drawn, so they settle
   * together, and one failure must not hide the other - the wallet and the
   * membership are independent features.
   *
   * Takes the token rather than reading the session, because a guest who
   * verifies their number at the submit button has one by the time they are
   * halfway through this booking, and their benefits belong in the total they
   * are about to confirm rather than in their next visit.
   *
   * `isStale` lets the mount effect drop a response that arrives after the
   * slug has changed. Called with no guard - from the submit button - it has
   * nothing to be stale against.
   */
  const loadCustomerExtras = useCallback(
    async (token, isStale) => {
      if (!token) {
        setCustomerAuthResolved(true);

        return;
      }

      const [walletResult, membershipResult] = await Promise.allSettled([
        fetch("/api/customer/wallet", {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => (r.ok ? r.json() : null)),

        fetch(`/api/tenant/${encodeURIComponent(slug)}/membership`, {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => (r.ok ? r.json() : null)),
      ]);

      for (const [label, result] of [
        ["wallet", walletResult],
        ["membership", membershipResult],
      ]) {
        if (result.status === "rejected") {
          console.error(
            `Booking page: ${label} request failed:`,
            result.reason,
          );
        }
      }

      if (isStale?.()) return;

      if (walletResult.status === "fulfilled") {
        const walletData = walletResult.value?.wallet || null;

        setWallet(walletData);

        /*
         * A redeemer customer's signup bonus is applied to this booking by the
         * server whether or not they tick anything. Pre-ticking the toggle is
         * not what makes that happen - it only means the reduction appears in
         * the total they are about to confirm, with a reason, instead of
         * arriving later as an unexplained debit. Unticking sends
         * couponBonusOptOut, which is how they keep it for next time.
         */
        if (Number(walletData?.couponBonus?.amount || 0) > 0) {
          setUseWallet(true);
        }
      }

      if (membershipResult.status === "fulfilled") {
        setMyMembership(membershipResult.value?.myMembership || null);
      }

      setCustomerAuthResolved(true);
    },
    [slug],
  );

  /*
   * Logged-in customer? Resolve the session so the summary can offer wallet
   * payment and show the plan discount.
   *
   * This effect can both set AND clear: a missing link must wipe the
   * cached wallet/membership, otherwise the summary keeps rendering a
   * previous customer's benefits after they unlink.
   */
  useEffect(() => {
    if (!slug) {
      setCustomerAuthResolved(true);

      return;
    }

    let cancelled = false;

    const stored = getStoredCustomer(slug);

    if (!stored?.customer) {
      setCustomerAuth(null);
      setWallet(null);
      setMyMembership(null);
      setCustomerAuthResolved(true);

      return;
    }

    setCustomerAuth(stored);

    /*
     * The session fills in the identity the fields are hidden behind.
     *
     * Without this the phone field stays blank for a signed-in customer, and
     * then two things break at once: `validateForm` refuses the booking for a
     * missing phone, and `isCustomerLinked` compares an empty string against
     * the linked number, so the membership opt-in is silently dropped and the
     * member pays more than they should.
     */
    if (stored.customer.phone) {
      setPhone(stored.customer.phone);
    }

    if (stored.customer.name) {
      setName(stored.customer.name);
    }

    loadCustomerExtras(stored.token, () => cancelled).catch((error) => {
      console.error("Booking page: customer extras error:", error);

      if (!cancelled) {
        setCustomerAuthResolved(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [slug, loadCustomerExtras]);

  /*
   * The account page (or another tab) can clear the stored link while
   * this page is open. Without this the summary would keep showing a
   * logged-out customer's membership and wallet.
   */
  useEffect(() => {
    if (!slug) return;

    function onStorage(event) {
      /*
       * Compared against the shared key builders rather than the literals, so
       * the two cannot drift. These keys are the contract between the login
       * screen, the cart, this form and every other surface of the store.
       */
      if (
        event.key &&
        event.key !== tokenKey(slug) &&
        event.key !== customerKey(slug)
      ) {
        return;
      }

      const stored = getStoredCustomer(slug);

      if (stored?.customer) return;

      setCustomerAuth(null);
      setWallet(null);
      setMyMembership(null);
    }

    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, [slug]);

  /*
   * Restore incomplete booking form.
   */
  useEffect(() => {
    if (!slug) {
      setFormLoaded(true);
      return;
    }

    try {
      const saved = sessionStorage.getItem(storageKey);

      if (saved) {
        const parsed = JSON.parse(saved);

        /*
         * The draft does not overwrite the identity of a linked customer.
         *
         * Restoring it here would put back a number the verified token does
         * not carry, and the booking would be refused as phone_mismatch -
         * signed in and still unable to book, for a reason that looks like an
         * application bug. The link effect sets these too, and since it is
         * declared above this one its state lands last.
         */
        const linked = getStoredCustomer(slug)?.customer;

        if (parsed.name !== undefined && !linked?.phone) {
          setName(parsed.name);
        }

        if (parsed.phone !== undefined && !linked?.phone) {
          setPhone(parsed.phone);
        }

        if (parsed.date !== undefined) {
          setDate(parsed.date);
        }

        if (parsed.checkOut !== undefined) {
          setCheckOut(parsed.checkOut);
        }

        if (parsed.time !== undefined) {
          setTime(parsed.time);

          if (parsed.time) {
            setTimeConfirmed(true);
          }
        }

        if (parsed.guests !== undefined && !requestedGuests) {
          setGuests(parsed.guests);
        }

        if (
          (parsed.selectedResourceQuantities ||
            Array.isArray(parsed.selectedResourceIds)) &&
          !requestedRoomId
        ) {
          applyResourceSelection(
            parsed.selectedResourceQuantities || parsed.selectedResourceIds,
          );
        }

        if (parsed.address !== undefined) {
          setAddress(parsed.address);
        }

        if (parsed.notes !== undefined) {
          setNotes(parsed.notes);
        }

        if (parsed.activePeriod !== undefined) {
          setActivePeriod(parsed.activePeriod);
        }

        if (parsed.date) {
          setCalendarMonth(new Date(`${parsed.date}T00:00:00`));
        }
      }
    } catch {
      // Ignore invalid session data.
    }

    setFormLoaded(true);
  }, [
    applyResourceSelection,
    slug,
    storageKey,
    requestedGuests,
    requestedRoomId,
  ]);

  /*
   * Save incomplete booking form, so a half-filled one survives a reload or a
   * trip to the menu to look at something else.
   *
   * Stopped once the booking exists - `clearSavedForm` removes the key at that
   * point, and this effect would otherwise write the form straight back on the
   * next render, handing the next visit a booking that has already happened.
   */
  useEffect(() => {
    if (!formLoaded || !slug || placed) return;

    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          name,
          phone,
          date,
          checkOut,
          time,
          guests,
          selectedResourceIds,
          selectedResourceQuantities,
          address,
          notes,
          activePeriod,
        }),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [
    formLoaded,
    slug,
    placed,
    storageKey,
    name,
    phone,
    date,
    checkOut,
    time,
    guests,
    selectedResourceIds,
    selectedResourceQuantities,
    address,
    notes,
    activePeriod,
  ]);

  /*
   * Bookable shifts for the selected date, resolved from per-day hours
   * (main shift split around an optional break, plus an optional second
   * shift). Closed days yield no shifts and therefore no slots.
   */
  const selectedDayShifts = useMemo(
    () => getDayShifts(t?.businessHours, date || today),
    [t?.businessHours, date, today],
  );

  /*
   * True when the selected date is explicitly marked closed (vs simply
   * having no slots left today). Drives the closed-day message.
   */
  const isDayClosed = useMemo(() => {
    if (!date || !t?.businessHours) return false;

    const day = t.businessHours[getDayKey(date)];

    return Boolean(day && typeof day === "object" && day.closed === true);
  }, [date, t?.businessHours]);

  const closedDayKey = date ? getDayKey(date) : null;

  /*
   * Slots are spaced by the tenant's average preparation/service time
   * (prepTimeMins) - clamped to a sane 15–120 minute window.
   */
  const slotStep = Math.min(120, Math.max(15, Number(t.prepTimeMins) || 15));

  /*
   * Generate time slots across every shift of the selected day.
   */
  const timeSlots = useMemo(() => {
    if (!date) return [];

    /*
     * For today, hide past slots.
     */
    let minimumMinutes = 0;

    if (date === today) {
      const now = new Date();

      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      minimumMinutes = Math.ceil(currentMinutes / slotStep) * slotStep;
    }

    const slots = [];

    for (const shift of selectedDayShifts) {
      const openMinutes = timeToMinutes(shift.open);

      const closeMinutes = timeToMinutes(shift.close);

      /*
       * Last appointment can start `slotStep` minutes before closing.
       */
      const lastSlot = closeMinutes - slotStep;

      for (
        let minutes = Math.max(openMinutes, minimumMinutes);
        minutes <= lastSlot;
        minutes += slotStep
      ) {
        slots.push(minutesToTime(minutes));
      }
    }

    return slots;
  }, [date, today, slotStep, selectedDayShifts]);

  /*
   * Group slots by time period.
   */
  const groupedTimeSlots = useMemo(() => {
    return {
      Morning: timeSlots.filter((slot) => getTimeSlotGroup(slot) === "Morning"),

      Afternoon: timeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Afternoon",
      ),

      Evening: timeSlots.filter((slot) => getTimeSlotGroup(slot) === "Evening"),
    };
  }, [timeSlots]);

  /*
   * Per-slot state: whether it's still bookable, plus how much of the
   * resource pool is left.
   *
   * A tenant with several tables keeps every slot open until all of them
   * are taken, so `booked` alone must not close the slot - only
   * `remaining === 0` does.
   */
  function getSlotStatus(slot) {
    const info = slotAvailability[slot];

    if (info) {
      return {
        available: info.available !== false,

        remaining: Number(info.remaining ?? 0),

        capacity: Number(info.capacity ?? 1),
      };
    }

    /* Older/partial payloads: fall back to the flat taken-slot list. */
    return {
      available: !bookedSlots.includes(slot),

      remaining: 0,

      capacity: 1,
    };
  }

  /*
   * Slots still bookable - drives the per-period counts and the
   * "nothing left in this period" message.
   */
  const availableTimeSlots = useMemo(() => {
    return timeSlots.filter((slot) => getSlotStatus(slot).available);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeSlots, slotAvailability, bookedSlots]);

  /*
   * Same grouping as `groupedTimeSlots`, restricted to still-bookable
   * slots.
   */
  const groupedAvailableTimeSlots = useMemo(() => {
    return {
      Morning: availableTimeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Morning",
      ),

      Afternoon: availableTimeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Afternoon",
      ),

      Evening: availableTimeSlots.filter(
        (slot) => getTimeSlotGroup(slot) === "Evening",
      ),
    };
  }, [availableTimeSlots]);

  /*
   * Drop a chosen time that a fresh availability result just closed - this
   * is what happens when the guest switches to a table that's already
   * booked at that time.
   */
  useEffect(() => {
    if (!time || availabilityLoading) return;

    if (getSlotStatus(time).available) return;

    setTime("");
    setTimeConfirmed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotAvailability, bookedSlots, availabilityLoading]);

  /*
   * Automatically switch to an available period.
   */
  useEffect(() => {
    if (!timeSlots.length) return;

    const currentPeriodSlots = groupedTimeSlots[activePeriod] || [];

    if (currentPeriodSlots.length > 0) return;

    const firstAvailablePeriod = PERIODS.find(
      (period) => groupedTimeSlots[period.id]?.length > 0,
    );

    if (firstAvailablePeriod) {
      setActivePeriod(firstAvailablePeriod.id);
    }
  }, [timeSlots, groupedTimeSlots, activePeriod]);

  /*
   * Keep period synchronized with selected time.
   */
  useEffect(() => {
    if (!time) return;

    setActivePeriod(getTimeSlotGroup(time));
  }, [time]);

  const visibleDates = bookingDates.slice(dateWindowStart, dateWindowStart + 5);

  const currentPeriodSlots = groupedTimeSlots[activePeriod] || [];

  /*
   * Still-bookable slots in the active period. The full list still renders
   * (taken times greyed out), but a period with nothing left is called out.
   */
  const availablePeriodSlots = groupedAvailableTimeSlots[activePeriod] || [];

  /*
   * Don't show a huge list of 15-minute slots.
   *
   * First 9 slots are shown.
   * User can expand the selected period.
   *
   * Bookable times are listed first so the collapsed view never opens on
   * a wall of already-taken slots.
   */
  const visibleTimeSlots = useMemo(() => {
    if (showMoreTimes) return currentPeriodSlots;

    const open = currentPeriodSlots.filter(
      (slot) => getSlotStatus(slot).available,
    );

    /* Enough bookable times already - no need to pad with taken ones. */
    if (open.length >= 9) return open.slice(0, 9);

    const taken = currentPeriodSlots.filter(
      (slot) => !getSlotStatus(slot).available,
    );

    return [...open, ...taken].slice(0, 9);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPeriodSlots, showMoreTimes, slotAvailability, bookedSlots]);

  const canGoPreviousDates = dateWindowStart > 0;

  const canGoNextDates = dateWindowStart + 5 < bookingDates.length;

  /*
   * Custom calendar month dates.
   */
  const calendarDays = useMemo(
    () => getMonthDays(calendarMonth),
    [calendarMonth],
  );

  const calendarMonthFirstDate = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1,
  );

  const calendarMonthLastDate = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() + 1,
    0,
  );

  const minimumCalendarMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  );

  const maximumBookingDate = parseLocalDate(
    bookingDates[bookingDates.length - 1],
  );

  const maximumCalendarMonth = new Date(
    maximumBookingDate.getFullYear(),
    maximumBookingDate.getMonth(),
    1,
  );

  const canGoPreviousCalendarMonth =
    calendarMonthFirstDate >= minimumCalendarMonth;

  const canGoNextCalendarMonth = calendarMonthFirstDate < maximumCalendarMonth;

  function selectDate(selectedDate) {
    setDate(selectedDate);
    setTime("");
    setTimeConfirmed(false);
    setShowMoreTimes(false);

    setCalendarMonth(new Date(`${selectedDate}T00:00:00`));
  }

  function selectTime(selectedTime) {
    setTime(selectedTime);
    setTimeConfirmed(true);
    setShowMoreTimes(false);
  }

  function moveDateWindow(direction) {
    setDateWindowStart((current) => {
      const next = current + direction * 5;

      return Math.min(Math.max(next, 0), Math.max(bookingDates.length - 5, 0));
    });
  }

  function handleCalendarDateSelect(day) {
    if (!day) return;

    const selectedDate = getLocalDateString(day);

    if (selectedDate < today) return;

    if (!bookingDates.includes(selectedDate)) {
      return;
    }

    selectDate(selectedDate);
    setShowDatePicker(false);
  }

  function moveCalendarMonth(direction) {
    setCalendarMonth((current) => {
      const next = new Date(current);

      next.setMonth(next.getMonth() + direction);

      return next;
    });
  }

  /*
   * How many units of one resource the guest may claim. Live availability
   * wins over the advertised stock so two guests cannot both pick the last
   * room; stock is the fallback before availability returns.
   */
  function maxResourceUnits(id) {
    const resource = resources.find((item) => item.id === id);
    const info = config.stay ? roomAvailability[id] : resourceAvailability[id];

    const stock = Math.max(
      1,
      Number(resource?.stockQty ?? info?.stockQty ?? 1) || 1,
    );

    if (!info || typeof info.remaining !== "number") return stock;

    return Math.max(0, Math.min(stock, info.remaining));
  }

  function setStayRoomQuantity(id, quantity) {
    const next = { ...selectedResourceQuantities };
    const capped = Math.min(
      Math.max(0, Math.trunc(Number(quantity) || 0)),
      maxResourceUnits(id),
    );

    if (capped < 1) {
      delete next[id];
    } else {
      next[id] = capped;
    }

    applyResourceSelection(next);
  }

  function toggleStayRoom(id) {
    setStayRoomQuantity(id, selectedResourceQuantities[id] ? 0 : 1);
  }

  function bumpResourceQuantity(id, direction) {
    setStayRoomQuantity(id, (selectedResourceQuantities[id] || 1) + direction);
  }

  function clearSavedForm() {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors.
    }
  }

  /* =========================================================
     IDENTITY GATE
     ========================================================= */

  /*
   * Prove the number before the booking goes out.
   *
   * The sheet opens here rather than after a rejection. /api/booking answers
   * 409 `otp_required` whenever the number already belongs to an account, which
   * meant a first-time guest and a returning customer got visibly different
   * treatment for the same button press - and only the second was told why.
   * Gating up front gives everyone the same step, and the 409 handling further
   * down now only fires for a session that went stale while the form was open.
   *
   * The name is not asked for here, and that is deliberate. The sheet collects
   * it only after the number has been proved, and only when the account turns
   * out to have none. Asking earlier tells anyone who mistyped into a real
   * customer's number that it was one.
   */
  function askForVerification(target) {
    openSoftLogin({
      initialPhone: target || phone || "",
      reason: "Verify your number to confirm your booking.",

      onVerified: ({ token, customer }) =>
        withVerifiedSession({ token, customer }),
    });
  }

  /*
   * Carry on with a session the customer has just proved.
   *
   * Adopting it is the point - the booking is attached to an account, so their
   * history tab is signed in afterwards without a second login, and the retry
   * can carry the token the server asks for.
   */
  async function withVerifiedSession({ token, customer }) {
    setCustomerAuth({ token, customer });

    setNameAsked(false);

    /* Identity is the session's, not the form's, so the verified number and
       name win over whatever was sitting in the fields before. */
    setPhone(customer?.phone || phone);
    setName(customer?.name || name);

    /* A newly linked customer may have a wallet balance and an active
       membership that were invisible a moment ago, and both change what they
       are about to be charged. Reloaded *before* the request goes out, and
       awaited, so the wallet debit they just opted into is not racing the
       submit that spends it. */
    await loadCustomerExtras(token);

    await submitBooking({ authToken: token, customer });
  }

  /*
   * `identity` overrides the name and number this checks.
   *
   * The fields are the source of truth for a first press, but not for a retry
   * straight after a soft login: the verified number reaches
   * `submitBooking` as an argument in the same tick as the `setPhone` that
   * would put it in state, so reading state here would validate the empty
   * field the customer never touched and refuse a booking they had just proved
   * they were allowed to make.
   */
  function validateForm(identity) {
    const checkName = identity?.name ?? name;
    const checkPhone = identity?.phone ?? phone;

    /*
     * A name is required only once the server has said this booking has none.
     *
     * Checking it any earlier asks a returning customer to re-type a label the
     * salon already holds, and the new spelling is what the booking gets filed
     * under. So the field stays hidden until `name_required` reveals it, and
     * this guard only ever runs on a second submit with the field visible.
     */
    if (nameAsked && !checkName.trim()) {
      toast.error("Please enter your name.");
      return false;
    }

    if (!checkPhone.trim()) {
      toast.error("Please enter your phone number.");
      return false;
    }

    const cleanPhone = normalizePhone(checkPhone);

    if (!cleanPhone) {
      toast.error("Please enter a valid phone number.");
      return false;
    }

    if (!date) {
      toast.error(
        config.stay
          ? "Please select a check-in date."
          : "Please select a date.",
      );
      return false;
    }

    if (config.stay) {
      if (!checkOut) {
        toast.error("Please select a check-out date.");
        return false;
      }

      if (checkOut <= date) {
        toast.error("Check-out must be after check-in.");
        return false;
      }

      if (selectedResourceIds.length === 0) {
        toast.error("Please select a room.");
        return false;
      }
    } else if (!time) {
      toast.error("Please select a time.");
      return false;
    }

    if (config.showGuests && (!guests || Number(guests) < 1)) {
      toast.error(
        `Please select the number of ${config.guestsLabel.toLowerCase()}.`,
      );

      return false;
    }

    if (config.showAddress && !address.trim()) {
      toast.error("Please enter your delivery address.");
      return false;
    }

    if ((template === "salon" || template === "spa") && !selectedService) {
      toast.error("Please select a service first.");
      return false;
    }

    return true;
  }

  /*
   * The submit button.
   *
   * A linked customer goes straight through. Everyone else proves their number
   * first, and the booking goes out the moment it checks out - the form is
   * already filled in, so there is no second confirmation click.
   */
  async function handleSubmit(event) {
    event.preventDefault();

    if (!validateForm()) return;

    if (!customerAuth?.token) {
      return askForVerification(phone);
    }

    await submitBooking();
  }

  /*
   * The booking request.
   *
   * Split out of `handleSubmit` because the OTP gate needs to run it again the
   * moment it holds a token, and the obvious way to do that -
   * `handleSubmit(new Event("submit"))` - reaches into a form handler to reuse
   * a function that never needed a form.
   *
   * `authToken` is passed rather than read from `customerAuth` for the same
   * reason the cart does it: `setCustomerAuth` does not change `customerAuth`
   * until React re-renders, so a caller that has just set it still holds the
   * previous value. Reading it here would resend without the token, the server
   * would answer 409 `otp_required` a second time, and the gate would re-send
   * the SMS - clicking again repeating it, which reads as a dead button.
   */
  async function submitBooking({ authToken, customer } = {}) {
    if (serviceCombinationUnavailable) {
      toast.error("This service combination is unavailable.");
      return;
    }

    const token = authToken || customerAuth?.token;

    /*
     * Who the booking is for, for the same reason the token is passed rather
     * than read from state.
     *
     * `withVerifiedSession` calls this in the same tick as its `setPhone`, so
     * the `phone` state is still whatever was typed before the sheet opened -
     * empty, in the normal case where the customer never touched the field.
     *
     * A verified identity outranks the field by definition: this is the same
     * preference the server applies when a token is present, and sending the
     * stale form value next to a token for a different number is precisely what
     * triggers `phone_mismatch`.
     */
    const linked = customer || customerAuth?.customer || null;

    const identity = {
      name: (linked?.name || name).trim(),
      phone: (linked?.phone || phone).trim(),
      address,
    };

    if (!validateForm(identity)) return;

    /*
     * Digits only, for the OTP gate below.
     *
     * `validateForm` has its own copy, and reading that one from here would
     * be a ReferenceError - different function. It would fire exactly when
     * the server answers `otp_required`, so the gate would never open: the
     * request would throw instead, and the customer would see the red toast
     * for the crash rather than the OTP step.
     */
    const cleanPhone = normalizePhone(identity.phone);

    setPlacing(true);

    try {
      const selectedRoom = config.stay ? stayRooms[0] || null : null;

      const payload = {
        tenantSlug: slug,

        customer: {
          name: identity.name,
          phone: identity.phone,
          address: identity.address.trim(),
        },

        bookingType: config.bookingType,

        resourceId: selectedResourceId || undefined,

        /*
         * The first resource remains primary for older readers. The quantity
         * map is authoritative: it decides how many units are reserved and
         * what the tenant-side price is for every booking type.
         */
        ...(selectedResourceIds.length > 0
          ? {
              resourceIds: selectedResourceIds,
              resourceQuantities: selectedResourceQuantities,
            }
          : {}),

        ...(config.stay
          ? {
              stay: {
                checkIn: date,
                checkOut,
                nights: stayNights,
                guests: Number(guests || 0),
                rooms: selectedResourceUnits,
                resourceIds: selectedResourceIds,
                resourceQuantities: selectedResourceQuantities,
                resourceNames: stayRooms
                  .map((room) => room.name)
                  .filter(Boolean),
                checkInTime: stayTimes.checkIn,
                checkOutTime: stayTimes.checkOut,
              },
            }
          : {}),

        staffId: showStaffPreference ? selectedStaffId || undefined : undefined,

        scheduledAt: config.stay
          ? `${date}T${stayTimes.checkIn}:00`
          : `${date}T${time}:00`,

        ...(config.stay ? { checkOut } : {}),

        guests: config.showGuests ? Number(guests) : undefined,

        notes: notes.trim(),

        occasion: "",

        ...(token && walletApplied > 0 ? { walletApplied } : {}),

        /*
         * Sent whenever a coupon bonus is held, not only when the toggle is
         * on. Unticking is how the customer keeps the bonus for the next
         * booking, and this is the only signal that says so - without it the
         * server applies the bonus they just declined.
         */
        ...(token && Number(wallet?.couponBonus?.amount || 0) > 0
          ? { couponBonusOptOut: !useWallet }
          : {}),

        /*
         * /api/booking resolves the membership by the *submitted phone*, so
         * the opt-in is only forwarded while the link still matches the
         * form. The membership discount also applies to guests who are not
         * logged in - the server finds them by phone - which is why this
         * isn't gated on the token.
         */
        ...(isCustomerLinked ? { applyMembership: useMembership } : {}),

        service:
          config.stay && selectedRoom
            ? {
                id: selectedRoom.id,

                name: stayRooms.length
                  ? stayRooms.map((room) => room.name || "Room").join(", ")
                  : selectedRoom.name || "Room",

                /*
                 * Each resource stores a per-night price; the booking line
                 * carries the full stay (price × nights × rooms) so the
                 * WhatsApp message and the invoice show what the guest pays.
                 */
                price: stayTotal,

                duration: null,

                variantLabel: [
                  `${Math.max(1, stayNights)} ${stayNights === 1 ? "night" : "nights"}`,
                  `${selectedResourceUnits} ${
                    selectedResourceUnits === 1 ? "room" : "rooms"
                  }`,
                ].join(" · "),

                addons: [],
              }
            : selectedService
              ? {
                  id: selectedService.id,

                  name:
                    selectedService.name || selectedService.title || "Service",

                  price: submittedServicePrice,
                  variantKey: variantSelection.variantKey,
                  variantOptionIds: variantSelection.variantOptionIds,
                  addonIds: variantSelection.addonIds,

                  duration:
                    selectedService.duration ||
                    selectedService.durationMinutes ||
                    null,

                  /*
                   * "Duration: 60 min | Style: Curly" - the salon needs to see
                   * which option the customer picked, since a booking stores a
                   * single combined line rather than one line per variant.
                   */
                  variantLabel: variantSelection.label || null,

                  /*
                   * The ticked add-ons, in the same `{ name, price }` shape the
                   * order lines use, so the booking reads back identically
                   * wherever an order line is rendered.
                   */
                  addons: variantSelection.addons,
                }
              : null,
      };

      const response = await fetch("/api/booking", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",

          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },

        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        /*
         * Neither of these is a failure. The order was never wrong - the
         * server is asking a question the form has to answer, so each one
         * returns instead of throwing, and the customer sees the OTP panel or
         * the name field rather than a red toast about a booking that did not
         * happen.
         */
        if (response.status === 409 && result?.code === "otp_required") {
          /*
           * A stale session: this form thought it was signed in as one number
           * and the server disagreed. Re-open the sheet for the number actually
           * typed - the same path the submit button takes when nobody is signed
           * in at all, so there is one way to prove a number here and one place
           * the retry comes from.
           */
          askForVerification(cleanPhone);

          return;
        }

        /*
         * The server wants a name for this booking, which is the only thing
         * that reveals the field. No reason is given for why it is asking:
         * whether the number is new or merely unlinked is not something this
         * page can say before the number has been proved.
         */
        if (response.status === 400 && result?.code === "name_required") {
          setNameAsked(true);
          toast.error("Please enter your name.");

          return;
        }

        /*
         * Signed in as one number, booking with another. The server refuses
         * rather than guessing whose booking this is.
         *
         * Unreachable while the fields are hidden, since a linked customer's
         * `phone` is their token's phone. Kept as a toast rather than removed
         * because a stale stored session can outlive the prefill, and a
         * readable error beats a silent no-op.
         */
        if (response.status === 409 && result?.code === "phone_mismatch") {
          toast.error(
            result?.error ||
              "That number is not the one you're signed in with. Unlink and try again.",
          );

          return;
        }

        throw new Error(
          result?.error || result?.message || "Unable to place booking.",
        );
      }

      const whatsapp =
        result?.whatsappUrl || result?.whatsappURL || result?.whatsapp || "";

      const bookingReference =
        result?.bookingId || result?.orderId || result?.id || "";

      clearSavedForm();

      toast.success("Booking request received");

      /*
       * The confirmation lives on the account page from here.
       *
       * It used to be a whole screen owned by this file, which meant a guest
       * who booked had no history to come back to and nothing to show the
       * salon if they lost the WhatsApp message. The number is proved before a
       * booking is created, so there is always an account to file it under and
       * an Orders tab to announce it in.
       */
      writeStoredOrderSuccess(slug, {
        kind: "booking",

        bookingId: bookingReference || null,

        whatsappUrl: whatsapp || null,

        serviceName: config.stay
          ? stayRooms
              .map((room) => room.name)
              .filter(Boolean)
              .join(", ") || null
          : selectedService?.name || selectedService?.title || null,

        serviceVariant: config.stay
          ? [
              `${date} → ${checkOut}`,
              `${Math.max(1, stayNights)} ${stayNights === 1 ? "night" : "nights"}`,
              `${selectedResourceUnits} ${
                selectedResourceUnits === 1 ? "room" : "rooms"
              }`,
              `${guests} guests`,
            ].join(" · ")
          : variantSelection.label || null,

        serviceAddons: config.stay ? [] : variantSelection.addons,

        staffName: showStaffPreference
          ? staffList.find((member) => member.id === selectedStaffId)?.name ||
            null
          : null,

        date: date || null,
        time: config.stay ? stayTimes.checkIn : time || null,

        /*
         * Stored as a real timestamp rather than left as a date and a time
         * string. `date` is a local "YYYY-MM-DD" and `time` is whatever the
         * slot list printed, so the pair means nothing without the store's own
         * timezone behind it - which is exactly what the banner has to resolve
         * when it shows this back on the account page tomorrow.
         */
        scheduledAt:
          date && (time || config.stay)
            ? new Date(
                `${date}T${config.stay ? stayTimes.checkIn : time}:00`,
              ).toISOString()
            : null,
      });

      setPlaced(true);

      openExternalUrl(whatsapp);

      router.push(`${getTenantUrl(slug, "/account")}?tab=orders`);
    } catch (error) {
      console.error(error);

      toast.error(
        error?.message || "Unable to place booking. Please try again.",
      );
    } finally {
      setPlacing(false);
    }
  }

  function handleBack() {
    router.back();
  }

  /*
   * Drop the stored customer link for this tenant.
   *
   * Goes through the shared session rather than deleting the keys directly, so
   * the avatar in the corner empties on the same render and other open tabs
   * pick it up via the `storage` event. The opt-ins are cleared too -
   * otherwise the discount box would stay ticked with nothing behind it.
   */
  function unlinkCustomer() {
    if (!slug) return;

    signOut();

    setCustomerAuth(null);
    setWallet(null);
    setMyMembership(null);
    setUseMembership(false);
    setUseWallet(false);

    /*
     * The identity goes with the link.
     *
     * Both fields were filled from the session rather than typed, so leaving
     * them would put a verified number back in front of someone who has just
     * asked to be unlinked, still marked as theirs. The point of unlinking is
     * to book as a guest, which means the guest flow starts empty.
     */
    setPhone("");
    setName("");
    setNameAsked(false);

    toast.success("Customer account unlinked");
  }

  /*
   * What the chosen options and ticked add-ons add to the base service price,
   * and what the customer and the salon read back.
   *
   * A booking keeps a single line, so the variant choices are combined into
   * one label; the add-ons are carried in the same `{ name, price }` shape an
   * order line uses. Both deltas fold into the single unit price the bill
   * arithmetic reads.
   */
  const variantSelection = useMemo(() => {
    const selection = buildProductSelection(selectedService, {
      variantIdx,
      selectedAddons,
    });

    return {
      label: selection.variantLabel || "",
      delta: selection.variantDelta,
      addons: selection.addons,
      addonTotal: selection.addonTotal,
      unitPrice: selection.unitPrice,
      variantKey: selection.variantKey,
      variantOptionIds: selection.variantOptionIds,
      addonIds: selection.addonIds,
      combinationAvailable: selection.combinationAvailable,
    };
  }, [selectedService, variantIdx, selectedAddons]);

  /*
   * Payment summary math (display only). The membership discount is an
   * estimate from the member's plan percentage, capped by their remaining
   * balance; the wallet debit is capped at the discounted payable.
   *
   * The base includes the chosen variant deltas and add-ons so the summary
   * and the submitted price agree - /api/booking recomputes the membership
   * discount from whatever this submits.
   */
  const serviceOnlyPrice = selectedService
    ? variantSelection.unitPrice
    : 0;
  const serviceCombinationUnavailable =
    usesVariantCombinations(selectedService) &&
    !variantSelection.combinationAvailable;

  /*
   * Non-stay resources (tables, chairs, equipment) can carry their own price.
   * The server adds that charge as its own order line, so the submitted
   * service price must stay service-only even though the guest sees the
   * combined amount here.
   */
  const extraResourceCharge = config.stay
    ? 0
    : stayRooms.reduce(
        (sum, resource) =>
          sum +
          Math.max(0, Number(resource.price || 0) || 0) * resource.quantity,
        0,
      );

  const servicePrice = config.stay
    ? stayTotal
    : serviceOnlyPrice + extraResourceCharge;

  const submittedServicePrice = config.stay ? stayTotal : serviceOnlyPrice;

  /*
   * The link only counts while the form phone still matches the linked
   * account.
   *
   * /api/booking looks the membership up by the *submitted phone*
   * (ensureCustomerRecord → applyMembershipDiscount), so a member who
   * clears or changes the phone number must not keep seeing (or opting
   * into) a discount the server would not grant. The wallet is stricter
   * still - it needs the JWT.
   */
  const linkedPhone = normalizePhone(customerAuth?.customer?.phone);

  const isCustomerLinked = computeCustomerLinked(customerAuth, phone);

  /*
   * Why the membership toggle can't be used right now, or "" when it can.
   *
   * The card always renders for a member - previously it silently vanished
   * whenever the balance ran out or no service was picked, which read as
   * "my membership disappeared". Each condition mirrors a real server
   * guard in computeScopedMembershipDiscount.
   */
  const membershipBlocker = getMembershipBlocker(
    myMembership,
    servicePrice,
    selectedService,
  );

  const membershipDiscount = estimateMembershipDiscount(
    myMembership,
    servicePrice,
    selectedService,
    membershipBlocker,
  );

  /*
   * Losing the link (phone cleared/replaced, or an unlink) must drop the
   * opt-ins too - otherwise the box stays ticked for an account the
   * server is about to bill as a different customer.
   *
   * The fetched membership/wallet stay cached so retyping the same number
   * brings the card straight back without another round trip.
   */
  useEffect(() => {
    if (isCustomerLinked) return;

    setUseMembership(false);
    setUseWallet(false);
  }, [isCustomerLinked]);

  /*
   * Same for a membership that just became ineligible (balance spent,
   * service deselected). Don't keep asking the server for a discount it
   * will refuse.
   */
  useEffect(() => {
    if (!membershipBlocker) return;

    setUseMembership(false);
  }, [membershipBlocker]);

  /*
   * Membership is opt-in (mirroring the wallet toggle): the estimate
   * only enters the totals when the member ticks the box. The server
   * re-checks eligibility (scope) authoritatively at booking.
   */
  const payableBeforeWallet = Math.max(
    0,
    servicePrice - (useMembership ? membershipDiscount : 0),
  );

  /*
   * The wallet needs the JWT (unlike the membership, which the server keys
   * by phone) and can only settle a positive payable - /api/booking runs it
   * behind `jwtCustomerId && payable > 0`.
   */
  const walletApplied =
    isCustomerLinked && useWallet && wallet && payableBeforeWallet > 0
      ? Math.min(Number(wallet.balance || 0), payableBeforeWallet)
      : 0;

  const payable = Math.max(0, payableBeforeWallet - walletApplied);

  return (
    <main className="min-h-screen bg-neutral-50 pb-32 md:pb-12">
      <div className="mx-auto w-full max-w-2xl px-4 pt-4 sm:px-6">
        {/* Header */}
        <div className="mb-5 flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
            aria-label="Go back"
          >
            <ArrowLeft size={19} />
          </button>

          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-neutral-500">
              {toDisplayName(t.name) || "Business"}
            </p>

            <h1 className="truncate text-xl font-bold text-neutral-900">
              {config.title}
            </h1>
          </div>
        </div>

        {/* Intro */}
        <div className="mb-5 rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="text-sm text-neutral-500">{config.subtitle}</p>

          {(template === "salon" || template === "spa") && (
            <div className="mt-3">
              {selectedService ? (
                <div
                  className="rounded-xl px-3.5 py-3"
                  style={{
                    backgroundColor: `${t.primaryColor || "#111827"}0D`,
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-neutral-500">
                        Selected service
                      </p>

                      <p className="mt-0.5 truncate text-sm font-semibold text-neutral-900">
                        {selectedService.name ||
                          selectedService.title ||
                          "Service"}
                      </p>

                      <div className="mt-1">
                        <ProductLabelMarker
                          t={t}
                          value={selectedService.diet}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        router.push(getTenantUrl(slug, "/services"))
                      }
                      className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition hover:bg-white"
                      style={{
                        color: getReadableTextColor(
                          t.primaryColor || "#111827",
                        ),
                      }}
                    >
                      Change
                    </button>
                  </div>

                  {servicePrice > 0 && (
                    <p className="mt-2 text-sm font-semibold text-neutral-900">
                      ₹{servicePrice.toLocaleString("en-IN")}
                    </p>
                  )}

                  {variantSelection && variantSelection.label && variantSelection.label.length > 0 && (
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {variantSelection.label}
                    </p>
                  )}

                  {variantSelection && variantSelection.addons.length > 0 && (
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {variantSelection.addons
                        .map((addon) =>
                          addon.price
                            ? `${addon.name} (+₹${addon.price.toLocaleString(
                                "en-IN",
                              )})`
                            : addon.name,
                        )
                        .join(" · ")}
                    </p>
                  )}
                </div>
              ) : (
                <div
                  className="rounded-xl border border-dashed px-3.5 py-3"
                  style={{
                    borderColor: `${getReadableTextColor(
                      t.primaryColor || "#111827",
                    )}40`,
                    backgroundColor: `${t.primaryColor || "#111827"}05`,
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: `${t.primaryColor || "#111827"}12`,
                          color: getReadableTextColor(
                            t.primaryColor || "#111827",
                          ),
                        }}
                      >
                        <ShoppingBag size={17} />
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900">
                          Select a service
                        </p>

                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          Choose a service before booking
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        router.push(getTenantUrl(slug, "/services"))
                      }
                      className="shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white transition hover:opacity-90"
                      style={{
                        backgroundColor: t.primaryColor || "#111827",
                        color: getReadableColor(t.primaryColor || "#111827"),
                      }}
                    >
                      Select Service
                    </button>
                  </div>
                </div>
              )}

              {selectedService?.variants?.length > 0 && (
                <div className="mt-3 space-y-3">
                  {selectedService.variants.map((variant, variantIndex) => {
                    const key = variant.id || `variant-${variantIndex}`;

                    const options = variant.options || [];

                    const selectedIndex = variantIdx[key] ?? 0;

                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-neutral-200 bg-white p-3.5"
                      >
                        <p className="text-xs font-semibold text-neutral-700">
                          {variant.name}
                        </p>

                        <div className="mt-2 flex flex-wrap gap-2">
                          {options.map((option, optionIndex) => {
                            const active = selectedIndex === optionIndex;

                            const delta = Number(option.priceDelta || 0);

                            return (
                              <button
                                key={option.id || optionIndex}
                                type="button"
                                onClick={() =>
                                  setVariantIdx((previous) => ({
                                    ...previous,
                                    [key]: optionIndex,
                                  }))
                                }
                                className="rounded-xl border px-3 py-2 text-xs font-medium transition"
                                style={
                                  active
                                    ? {
                                        backgroundColor:
                                          t.primaryColor || "#111827",
                                        borderColor:
                                          t.primaryColor || "#111827",
                                        color: getReadableColor(
                                          t.primaryColor || "#111827",
                                        ),
                                      }
                                    : {
                                        borderColor: "#E5E5E5",
                                        color: "#404040",
                                      }
                                }
                              >
                                {option.label}

                                {usesVariantCombinations(selectedService)
                                  ? ""
                                  : delta !== 0
                                    ? ` · ${delta > 0 ? "+" : "−"}₹${Math.abs(
                                        delta,
                                      ).toLocaleString("en-IN")}`
                                    : ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {serviceCombinationUnavailable && (
                <p className="mt-2 text-xs font-medium text-red-600" role="alert">
                  This service combination is unavailable. Choose another option.
                </p>
              )}

              {selectedService?.addons?.length > 0 && (
                <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-3.5">
                  <p className="text-xs font-semibold text-neutral-700">
                    Add-ons
                  </p>

                  <div className="mt-2 space-y-2">
                    {selectedService.addons.map((addon, addonIndex) => {
                      const key = addon.id || `addon-${addonIndex}`;

                      const checked = !!selectedAddons[key];

                      return (
                        <label
                          key={key}
                          className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs transition"
                          style={
                            checked
                              ? {
                                  borderColor: t.primaryColor || "#111827",
                                  backgroundColor: `${
                                    t.primaryColor || "#111827"
                                  }0D`,
                                }
                              : { borderColor: "#E5E5E5" }
                          }
                        >
                          <span className="flex items-center gap-2 font-medium text-neutral-800">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) =>
                                setSelectedAddons((previous) => ({
                                  ...previous,
                                  [key]: event.target.checked,
                                }))
                              }
                              style={{
                                accentColor: t.primaryColor || "#111827",
                              }}
                            />
                            {addon.name}
                          </span>

                          <span className="font-semibold text-neutral-700">
                            +₹
                            {Number(addon.price || 0).toLocaleString("en-IN")}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Existing selected service display for non-salon templates */}
          {selectedService && template !== "salon" && template !== "spa" && (
            <div
              className="mt-3 rounded-xl px-3.5 py-3"
              style={{
                backgroundColor: `${t.primaryColor || "#111827"}0D`,
              }}
            >
              <p className="text-xs text-neutral-500">Selected service</p>

              <div className="mt-0.5 flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-neutral-900">
                  {selectedService.name || selectedService.title || "Service"}
                </p>

                <ProductLabelMarker
                  t={t}
                  value={selectedService.diet}
                  className="mx-2"
                />

                {(selectedService.discountPrice || selectedService.price) && (
                  <p className="text-sm font-semibold text-neutral-900">
                    ₹{selectedService.discountPrice || selectedService.price}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <AsyncSubmitForm id="booking-form" onSubmit={handleSubmit} className="space-y-5">
          {/* DATE */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-neutral-900">
                  {config.stay ? "Check-in date" : "Choose date"}
                </h2>

                <p className="mt-0.5 text-xs text-neutral-500">
                  {config.stay
                    ? `Pick the day you arrive (check-in ${formatTime(stayTimes.checkIn)})`
                    : "Select a convenient day"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowDatePicker((prev) => !prev)}
              >
                <CalendarDays
                  size={19}
                  style={{ color: getReadableTextColor(t.primaryColor) }}
                />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => moveDateWindow(-1)}
                disabled={!canGoPreviousDates}
                className="flex h-10 w-8 shrink-0 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Previous dates"
              >
                <ChevronLeft size={17} />
              </button>

              <div className="grid flex-1 grid-cols-5 gap-1.5 sm:gap-2">
                {visibleDates.map((dateItem) => {
                  const selected = dateItem === date;

                  return (
                    <button
                      key={dateItem}
                      type="button"
                      onClick={() => selectDate(dateItem)}
                      className={`relative flex min-w-0 flex-col items-center rounded-xl border px-1 py-2.5 transition ${selected ? "border-transparent text-white shadow-sm" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"}`}
                      style={
                        selected
                          ? {
                              backgroundColor: getReadableTextColor(
                                t.primaryColor || "#111827",
                              ),
                            }
                          : undefined
                      }
                    >
                      <span
                        className={`text-[10px] font-medium ${selected ? "text-white/80" : "text-neutral-400"}`}
                      >
                        {getDateLabel(dateItem)}
                      </span>

                      <span className="mt-0.5 text-lg font-bold leading-tight">
                        {formatDateNumber(dateItem)}
                      </span>

                      <span
                        className={`text-[10px] ${selected ? "text-white/80" : "text-neutral-400"}`}
                      >
                        {formatDateMonth(dateItem)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => moveDateWindow(1)}
                disabled={!canGoNextDates}
                className="flex h-10 w-8 shrink-0 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Next dates"
              >
                <ChevronRight size={17} />
              </button>
            </div>

            {/* Custom date picker */}
            <div className="relative mt-3">
              {showDatePicker && (
                <div className="absolute left-0 right-0 z-50 mt-2 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xl">
                  {/* Calendar header */}
                  <div className="mb-4 flex items-center justify-between">
                    <button
                      type="button"
                      disabled={!canGoPreviousCalendarMonth}
                      onClick={() => moveCalendarMonth(-1)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-25"
                      aria-label="Previous month"
                    >
                      <ChevronLeft size={17} />
                    </button>

                    <div className="text-center">
                      <p className="text-sm font-bold text-neutral-900">
                        {formatMonthYear(calendarMonth)}
                      </p>

                      <p className="mt-0.5 text-[10px] text-neutral-400">
                        Select a date
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!canGoNextCalendarMonth}
                      onClick={() => moveCalendarMonth(1)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-200 text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-25"
                      aria-label="Next month"
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>

                  {/* Weekdays */}
                  <div className="mb-2 grid grid-cols-7">
                    {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
                      <div
                        key={`${day}-${index}`}
                        className="py-1 text-center text-[10px] font-semibold text-neutral-400"
                      >
                        {day}
                      </div>
                    ))}
                  </div>

                  {/* Calendar days */}
                  <div className="grid grid-cols-7 gap-1">
                    {calendarDays.map((day, index) => {
                      if (!day) {
                        return <div key={`empty-${index}`} className="h-10" />;
                      }

                      const dayString = getLocalDateString(day);

                      const isPast = dayString < today;

                      const isSelected = dayString === date;

                      const isToday = dayString === today;

                      const isAvailable =
                        bookingDates.includes(dayString) &&
                        getDayShifts(t?.businessHours, dayString).length > 0;

                      const disabled = isPast || !isAvailable;

                      return (
                        <button
                          key={dayString}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleCalendarDateSelect(day)}
                          className={`relative flex h-10 items-center justify-center rounded-xl text-xs font-semibold transition ${disabled ? "cursor-not-allowed text-neutral-200" : isSelected ? "text-white shadow-sm" : "text-neutral-700 hover:bg-neutral-100"}`}
                          style={
                            isSelected
                              ? {
                                  backgroundColor: t.primaryColor || "#111827",
                                  color: getReadableColor(
                                    t.primaryColor || "#111827",
                                  ),
                                }
                              : undefined
                          }
                        >
                          {day.getDate()}

                          {isToday && !isSelected && (
                            <span
                              className="absolute bottom-1 h-1 w-1 rounded-full"
                              style={{
                                backgroundColor: getReadableTextColor(
                                  t.primaryColor || "#111827",
                                ),
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Calendar actions */}
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-neutral-100 pt-3">
                    <button
                      type="button"
                      disabled={date === today}
                      onClick={() => {
                        selectDate(today);

                        setShowDatePicker(false);

                        setCalendarMonth(
                          new Date(
                            new Date().getFullYear(),
                            new Date().getMonth(),
                            1,
                          ),
                        );
                      }}
                      className="rounded-xl py-2 text-xs font-semibold transition hover:bg-neutral-50 disabled:text-neutral-300"
                      style={
                        date !== today
                          ? {
                              color: getReadableTextColor(
                                t.primaryColor || "#111827",
                              ),
                            }
                          : undefined
                      }
                    >
                      Go to Today
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowDatePicker(false)}
                      className="rounded-xl py-2 text-xs font-semibold text-neutral-500 transition hover:bg-neutral-50 hover:text-neutral-800"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* STAY (hotel / guest house) - check-out + room selection */}
          {config.stay && (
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
          )}

          {/* TIME */}
          {!config.stay && (
            <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-neutral-900">
                    Choose time
                  </h2>

                  <p className="mt-0.5 text-xs text-neutral-500">
                    Available every {slotStep} minutes
                  </p>
                </div>

                <Clock size={19} className="text-neutral-400" />
              </div>

              {!date ? (
                <div className="rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
                  Select a date first.
                </div>
              ) : time && timeConfirmed ? (
                <div
                  className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5"
                  style={{
                    borderColor: getReadableTextColor(
                      t.primaryColor || "#111827",
                    ),

                    backgroundColor: `${getReadableTextColor(t.primaryColor || "#111827")}08`,
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{
                        backgroundColor: getReadableTextColor(
                          t.primaryColor || "#111827",
                        ),
                      }}
                    >
                      <Clock size={18} />
                    </div>

                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-neutral-500">
                        Selected time
                      </p>

                      <p className="text-base font-bold text-neutral-900">
                        {formatTime(time)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setTimeConfirmed(false);

                      setShowMoreTimes(false);
                    }}
                    className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-600 hover:bg-white"
                  >
                    Change
                  </button>
                </div>
              ) : timeSlots.length === 0 ? (
                <div className="rounded-xl bg-neutral-50 px-4 py-5 text-center">
                  <Clock size={22} className="mx-auto text-neutral-400" />

                  <p className="mt-2 text-sm font-medium text-neutral-700">
                    {isDayClosed
                      ? `Closed on ${WEEK_DAYS.find((d) => d.key === closedDayKey)?.label || "this day"}`
                      : "No times available"}
                  </p>

                  <p className="mt-1 text-xs text-neutral-500">
                    {isDayClosed
                      ? `We're closed every ${WEEK_DAYS.find((d) => d.key === closedDayKey)?.label || "day"}. Please pick another date.`
                      : "Please choose another date."}
                  </p>
                </div>
              ) : (
                <>
                  {/* Period selector */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-neutral-100 p-1">
                    {PERIODS.map((period) => {
                      const count =
                        groupedAvailableTimeSlots[period.id]?.length || 0;

                      const selected = activePeriod === period.id;

                      const disabled = count === 0;

                      return (
                        <button
                          key={period.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setActivePeriod(period.id);

                            setShowMoreTimes(false);
                          }}
                          className={`rounded-lg px-2 py-2.5 text-center transition ${selected ? "bg-white shadow-sm" : "hover:bg-white/70"} ${disabled ? "cursor-not-allowed opacity-35" : ""}`}
                        >
                          <span
                            className={`block text-xs font-semibold ${selected ? "text-neutral-900" : "text-neutral-600"}`}
                          >
                            {period.label}
                          </span>

                          <span className="mt-0.5 block text-[9px] text-neutral-400">
                            {count > 0 ? `${count} slots` : "Unavailable"}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {currentPeriodSlots.length === 0 ? (
                    <div className="mt-4 rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
                      No times available in the {activePeriod.toLowerCase()}.
                    </div>
                  ) : availablePeriodSlots.length === 0 ? (
                    <div className="mt-4 rounded-xl bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
                      All {activePeriod.toLowerCase()} times are booked. Please
                      pick another time
                      {resources.length > 1 ? ` or ${resourceNoun}` : ""}.
                    </div>
                  ) : (
                    <>
                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-xs font-semibold text-neutral-700">
                            Available times
                          </p>

                          <p className="text-[11px] text-neutral-400">
                            {availablePeriodSlots.length} options
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {visibleTimeSlots.map((slot) => {
                            const {
                              available,
                              remaining,
                              capacity: slotCapacity,
                            } = getSlotStatus(slot);

                            const unavailable = !available;
                            const selected = time === slot;

                            /*
                             * With several tables/rooms, tell the guest how
                             * many are actually left instead of a flat
                             * "Available".
                             */
                            const scarcity =
                              !unavailable && slotCapacity > 1
                                ? remaining === 1
                                  ? "Last one left"
                                  : `${remaining} left`
                                : null;

                            return (
                              <button
                                key={slot}
                                type="button"
                                disabled={unavailable || availabilityLoading}
                                onClick={() => selectTime(slot)}
                                className={`relative rounded-xl border px-2 py-2.5 text-sm font-medium transition ${unavailable ? "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-300" : selected ? "text-white shadow-sm" : "bg-white text-neutral-700 hover:bg-neutral-50"}`}
                                style={
                                  unavailable
                                    ? undefined
                                    : {
                                        borderColor: getReadableTextColor(
                                          t.primaryColor || "#111827",
                                        ),
                                        ...(selected
                                          ? {
                                              backgroundColor:
                                                getReadableTextColor(
                                                  t.primaryColor || "#111827",
                                                ),
                                            }
                                          : {}),
                                      }
                                }
                              >
                                <span className="block">
                                  {formatTime(slot)}
                                </span>

                                <span
                                  className={`mt-0.5 block text-[9px] ${unavailable ? "text-neutral-400" : selected ? "text-white/70" : ""}`}
                                  style={
                                    !unavailable && !selected
                                      ? {
                                          color: getReadableTextColor(
                                            t.primaryColor || "#111827",
                                          ),
                                        }
                                      : undefined
                                  }
                                >
                                  {unavailable
                                    ? "Not available"
                                    : scarcity || "Available"}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {currentPeriodSlots.length > 9 && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowMoreTimes((current) => !current)
                          }
                          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-neutral-300 px-3 py-2.5 text-xs font-semibold text-neutral-600 transition hover:bg-neutral-50"
                        >
                          {showMoreTimes
                            ? "Show fewer times"
                            : `More ${activePeriod.toLowerCase()} times`}

                          <ChevronDown
                            size={14}
                            className={`transition ${showMoreTimes ? "rotate-180" : ""}`}
                          />
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </section>
          )}

          {/* CUSTOMER DETAILS */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
            <div className="mb-4">
              <h2 className="text-sm font-bold text-neutral-900">
                Your details
              </h2>

              <p className="mt-0.5 text-xs text-neutral-500">
                We’ll use these details for your booking.
              </p>
            </div>

            <div className="space-y-4">
              {/*
                A verified or linked session has already answered both
                questions this form could ask, so it asks neither. The number
                comes from the token, which is why it can't be edited here
                without breaking the identity the booking is filed under - the
                summary below shows it instead.
              */}
              {isCustomerLinked ? null : (
                <>
                  {/* Phone - asked first, because it is the identity */}
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                      Phone number
                    </label>

                    <PhoneInput
                      value={phone}
                      onChange={(nextPhone) => {
                        setPhone(nextPhone);
                        setNameAsked(false);
                      }}
                    />
                  </div>

                  {/*
                    NAME - revealed only by the server.

                    Sent empty on the first submit. /api/booking either stamps
                    the booking from the account it finds or answers 400
                    `name_required`, and only that answer puts this field on
                    screen. Nothing here checks whether the number is on file:
                    asking that before the number is proved told anyone who
                    mistyped into a real customer's number that it was one.
                  */}
                  {nameAsked && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                        Name
                      </label>

                      <input
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Enter your name"
                        autoComplete="name"
                        className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400"
                      />
                    </div>
                  )}
                </>
              )}

              {/*
                OTP gate - inline, so the number it applies to stays on
                screen. A dialog that covered the form would hide the very
                thing being confirmed.

              {/* LINKED ACCOUNT - makes the membership link visible and clearable */}
              {customerAuthResolved && customerAuth && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5">
                  <span className="min-w-0 text-xs text-neutral-600">
                    <span className="font-semibold text-neutral-800">
                      👤 Linked
                    </span>{" "}
                    {customerAuth.customer?.name || "customer"} ·{" "}
                    <span className="font-mono">{maskPhone(linkedPhone)}</span>
                    {!isCustomerLinked && (
                      <span className="mt-0.5 block text-[10px] text-amber-700">
                        Phone doesn’t match - your membership won’t apply.
                      </span>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={unlinkCustomer}
                    className="shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
                  >
                    Unlink
                  </button>
                </div>
              )}

              {/* RESOURCE PICKER (tables/rooms/beds when configured) */}
              {!config.stay && resources.length > 0 && (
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
              )}

              {/* STAFF PICKER (Team & Staff setting + active staff) */}
              {showStaffPreference && staffList.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                    Prefer a team member?{" "}
                    <span className="font-normal text-neutral-400">
                      (optional)
                    </span>
                  </label>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStaffId("")}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${selectedStaffId === "" ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-600"}`}
                    >
                      Any
                    </button>

                    {staffList.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setSelectedStaffId(member.id)}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${selectedStaffId === member.id ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-600"}`}
                      >
                        {member.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Guests - stays collect this with the check-in/out details */}
              {config.showGuests && !config.stay && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                    {config.guestsLabel}
                  </label>

                  <div className="relative">
                    <Users
                      size={17}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
                    />

                    <select
                      value={guests}
                      onChange={(event) => setGuests(event.target.value)}
                      className="w-full appearance-none rounded-xl border border-neutral-200 bg-white py-3 pl-10 pr-10 text-sm text-neutral-900 outline-none transition focus:border-neutral-400"
                    >
                      {Array.from({ length: 20 }, (_, index) => index + 1).map(
                        (value) => (
                          <option key={value} value={value}>
                            {value}{" "}
                            {value === 1
                              ? config.guestsLabel.replace(/s$/, "")
                              : config.guestsLabel}
                          </option>
                        ),
                      )}
                    </select>

                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
                    />
                  </div>
                </div>
              )}

              {/* Address */}
              {config.showAddress && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                    Delivery address
                  </label>

                  <div className="relative">
                    <MapPin
                      size={17}
                      className="absolute left-3.5 top-3.5 text-neutral-400"
                    />

                    <textarea
                      value={address}
                      onChange={(event) => setAddress(event.target.value)}
                      placeholder="Enter your delivery address"
                      rows={3}
                      className="w-full resize-none rounded-xl border border-neutral-200 bg-white py-3 pl-10 pr-3.5 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400"
                    />
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                  Notes{" "}
                  <span className="font-normal text-neutral-400">
                    (optional)
                  </span>
                </label>

                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Anything we should know?"
                  rows={3}
                  className="w-full resize-none rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400"
                />
              </div>
            </div>
          </section>

          {/* PAYMENT SUMMARY (room bookings + logged-in members) */}
          {/*
           * A room booking always gets a payment summary, even for a guest:
           * the nightly rate x nights is the price they are about to pay.
           * Other booking types keep the original rule - show the card only
           * when there is a membership or wallet benefit to explain.
           */}
          {customerAuthResolved &&
            (config.stay || (isCustomerLinked && (myMembership || wallet))) && (
              <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
                <h2 className="text-sm font-bold text-neutral-900">
                  Payment summary
                </h2>

                <div className="mt-3 space-y-2 text-sm">
                  {servicePrice > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500">
                        {config.stay ? "Room charges" : "Service price"}
                      </span>

                      <span className="font-semibold text-neutral-900">
                        ₹{servicePrice.toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}

                  {/*
                   * MEMBERSHIP (opt-in).
                   *
                   * Always rendered for a member. When it can't be used
                   * the checkbox is disabled with the reason spelled out,
                   * rather than the whole card silently vanishing.
                   */}
                  {isCustomerLinked && myMembership && (
                    <div
                      className={`rounded-xl p-3 ${membershipBlocker ? "bg-neutral-50 opacity-70" : "bg-neutral-50"}`}
                    >
                      <label
                        className={`flex items-center justify-between gap-2 ${membershipBlocker ? "cursor-not-allowed" : ""}`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={useMembership}
                            disabled={Boolean(membershipBlocker)}
                            onChange={(event) =>
                              setUseMembership(event.target.checked)
                            }
                            className="h-4 w-4 accent-[var(--storefront-primary)] disabled:cursor-not-allowed"
                          />

                          <span className="text-sm">
                            Use membership discount
                          </span>
                        </span>

                        <span className="text-sm font-bold text-green-700">
                          −₹{membershipDiscount.toLocaleString("en-IN")}
                        </span>
                      </label>

                      <p className="mt-1 text-[10px] leading-snug text-neutral-500">
                        👑 {myMembership.planName || "Membership"} ·{" "}
                        {Math.max(
                          0,
                          Number(myMembership.remaining || 0),
                        ).toLocaleString("en-IN", {
                          style: "currency",
                          currency: "INR",
                          maximumFractionDigits: 0,
                        })}{" "}
                        balance left
                        {membershipBlocker
                          ? ` · ${membershipBlocker}`
                          : " · deducted only when the booking is completed."}
                      </p>
                    </div>
                  )}

                  {useMembership && membershipDiscount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500">
                        Membership discount
                      </span>

                      <span className="font-semibold text-green-700">
                        −₹{membershipDiscount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}

                  {servicePrice > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500">Payable</span>

                      <span className="font-semibold text-neutral-900">
                        ₹{payableBeforeWallet.toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}

                  {/*
                   * WALLET - needs the JWT and a positive payable, which
                   * is why it's gated on `payableBeforeWallet > 0`
                   * (mirrors the `jwtCustomerId && payable > 0` guard in
                   * /api/booking).
                   */}
                  {wallet &&
                    Number(wallet.balance) > 0 &&
                    isCustomerLinked &&
                    payableBeforeWallet > 0 && (
                      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-neutral-50 p-3">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={useWallet}
                            onChange={(event) =>
                              setUseWallet(event.target.checked)
                            }
                            className="h-4 w-4 accent-[var(--storefront-primary)]"
                          />

                          <span className="text-sm">
                            {Number(wallet?.couponBonus?.amount || 0) > 0
                              ? `Apply your coupon bonus (₹${Number(
                                  wallet.couponBonus.amount,
                                ).toLocaleString("en-IN")})`
                              : `Pay from wallet (₹${Number(
                                  wallet.balance || 0,
                                ).toLocaleString("en-IN")})`}
                          </span>
                        </span>

                        <span className="text-sm font-bold text-green-700">
                          −₹{walletApplied.toLocaleString("en-IN")}
                        </span>
                      </label>
                    )}

                  {isCustomerLinked &&
                    wallet &&
                    Number(wallet.couponBonus?.amount || 0) > 0 && (
                      <div className="text-xs text-neutral-500">
                        {useWallet
                          ? "Your welcome bonus is covering this booking."
                          : "Untick to keep your welcome bonus for your next booking."}
                      </div>
                    )}

                  {/*
                   * Total only means something once there's a price to
                   * pay - restaurant/cafe bookings have none, so skip
                   * the row rather than showing a confident "₹0".
                   */}
                  {servicePrice > 0 && (
                    <div className="flex items-center justify-between border-t pt-2 font-bold">
                      <span>To pay</span>

                      <span>₹{payable.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                </div>
              </section>
            )}

          {/*
           * Link exists but the phone was cleared or replaced, so nothing
           * above applies. Say so instead of silently dropping the
           * benefits the customer believes they have.
           */}
          {customerAuthResolved &&
            customerAuth &&
            !isCustomerLinked &&
            (myMembership || wallet) && (
              <section className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-4 text-sm text-neutral-600 sm:p-5">
                <p className="font-semibold text-neutral-800">
                  Membership not applied
                </p>

                <p className="mt-1 text-xs leading-relaxed">
                  Enter the phone number this account is linked to (
                  <span className="font-semibold font-mono">
                    {maskPhone(linkedPhone)}
                  </span>
                  ) to use your{" "}
                  {myMembership ? "membership discount" : "wallet"}.
                </p>

                <button
                  type="button"
                  onClick={() => setPhone(linkedPhone)}
                  className="mt-2 text-xs font-semibold underline underline-offset-2 hover:opacity-70"
                >
                  Fill it in for me
                </button>
              </section>
            )}

          {/* SUBMIT */}
          <button
            type="submit"
            disabled={placing || serviceCombinationUnavailable}
            className="hidden w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-sm font-bold shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 md:flex bg-primary text-primary-foreground hover:bg-primary/90"
            style={{
              backgroundColor: getReadableTextColor(
                t.primaryColor || "#111827",
              ),
            }}
          >
            {serviceCombinationUnavailable ? (
              "Combination unavailable"
            ) : placing ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Confirming...
              </>
            ) : (
              <>
                <CalendarDays size={18} />
                Confirm Booking
              </>
            )}
          </button>

          <p className="pb-2 text-center text-[11px] leading-relaxed text-neutral-400">
            By continuing, you agree to share your booking details with{" "}
            {toDisplayName(t.name) || "this business"} for booking confirmation.
          </p>
        </AsyncSubmitForm>
      </div>

      {/*
       * On a phone the form is a single long column, so the only way to finish
       * would otherwise sit below every field. Pin the same submit to the bottom
       * of the viewport instead, matching the cart's Place order footer. Desktop
       * keeps the button in the form, where it is already in view.
       */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] md:hidden">
        <button
          type="submit"
          form="booking-form"
          disabled={placing || serviceCombinationUnavailable}
          className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-4 text-sm font-bold shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 bg-primary text-primary-foreground hover:bg-primary/90"
          style={{
            backgroundColor: getReadableTextColor(t.primaryColor || "#111827"),
          }}
        >
          {serviceCombinationUnavailable ? (
            "Combination unavailable"
          ) : placing ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Confirming...
            </>
          ) : (
            <>
              <CalendarDays size={18} />
              Confirm Booking
            </>
          )}
        </button>
      </div>
    </main>
  );
}
