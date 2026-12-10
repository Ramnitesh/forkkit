import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { formatDateTime } from "@/lib/utils";
import { BOOKINGS_KEY } from "@/lib/modules";
import { resolveTeamSettings } from "@/lib/team-settings";
import {
  createBooking,
  normalizeResourceSelections,
} from "@/lib/bookings";
import { formatTimeShort, resolveStayTimes } from "@/lib/business-hours";
import {
  formatStaySummary,
  normalizeStayDetails,
} from "@/lib/stay-details";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { verifyToken } from "@/lib/auth";
import { ensureCustomerRecord, findCustomerByPhone } from "@/lib/customers";
import { applyVariantCombinationPricing } from "@/lib/order-product-pricing";
import { buildWhatsAppUrl, normalizePhone } from "@/lib/phone";
import {
  applyMembershipDiscount,
} from "@/lib/membership";
import {
  applyWalletTransaction,
  getTenantEnabledModules,
  tenantHasWallet,
  getCustomerWalletBalance,
} from "@/lib/wallet";
import { getHeldRedeemerBonus, applyRedeemerBonusToOrder } from "@/lib/coupons";
import { logOrderEvent } from "@/lib/order-events";
import {
  createCustomerNotification,
  createNotification,
} from "@/lib/notifications";

/** POST /api/booking - reservations / appointments with WhatsApp notification. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const body = await request.json();

  const {
    tenantSlug,
    customer,
    bookingType,
    scheduledAt,
    checkOut,
    notes,
    occasion,
    service: submittedService,
    resourceId,
    resourceIds,
    resourceQuantities,
    stay,
    rooms,
    staffId,
    applyMembership,
  } = body;
  let service = submittedService;

  /*
   * A stay (hotel/guest house) supplies `checkOut` (a "YYYY-MM-DD" date).
   * Everything else keeps the classic slot model. The distinction drives
   * the availability check and the fields written on the order.
   */
  const checkOutDate = /^\d{4}-\d{2}-\d{2}$/.test(String(checkOut || ""))
    ? String(checkOut)
    : null;

  const isStay = Boolean(checkOutDate);

  /* -------------------------------------------------------
    GET TENANT
  ------------------------------------------------------- */

  const { rows: tenantRows } = await db.query(
    `
     SELECT
       id,
       name,
       template,
       "whatsappNumber",
       "prepTimeMins",
       "teamSettings",
       "businessHours"
     FROM tenants
     WHERE slug=$1
   `,
    [tenantSlug],
  );

  const tenant = tenantRows[0];

  if (!tenant) {
    return err("tenant not found", 404);
  }

  if (service) {
    const combinationPricing = await applyVariantCombinationPricing(
      db,
      tenant.id,
      [
        {
          ...service,
          qty: 1,
          unitPrice: service.unitPrice ?? service.price,
        },
      ],
    );

    if (!combinationPricing.ok) {
      return err(combinationPricing.error, 400);
    }

    service = combinationPricing.items[0];
  }

  /*
   * Check-in/out times are property settings, never client input. The booking
   * page sends a snapshot for convenience, but the server resolves them from
   * the tenant so every later surface reads the same authoritative values.
   */
  const stayTimes = resolveStayTimes(tenant.businessHours);

  /*
   * Resource ids and quantities travel together. Unique ids remain on the
   * order for older readers, while the quantity map is authoritative for
   * availability, price and the booking_resources join row.
   */
  const quantitySelections = normalizeResourceSelections(
    resourceQuantities || {},
  );

  const coveredIds = new Set(quantitySelections.map((item) => item.id));

  const extraIds = [
    ...new Set([
      resourceId,
      ...(Array.isArray(resourceIds) ? resourceIds : []),
    ]),
  ].filter((id) => id && !coveredIds.has(String(id).trim()));

  const requestedSelections = [
    ...quantitySelections,
    ...normalizeResourceSelections(extraIds),
  ];

  const requestedResourceIds = requestedSelections.map(
    (selection) => selection.id,
  );

  /* Platform access control: no new bookings for a suspended store. */
  const suspended = await tenantSuspendedGuard(tenant.id);

  if (suspended) return suspended;

  /* -------------------------------------------------------
     FEATURE GATE - bookings are a feature entitlement

     The orders page already locks booking-capable tenants out of
     processing when the `bookings` feature is not active (with a
     grandfathered exception for tenants holding booking records). This
     is the matching storefront-side enforcement so customers cannot
     place bookings nobody can process.
     Grandfathering mirrors lib/record-access: a tenant that already
     has booking records keeps taking new ones even after the feature is
     turned off.
  ------------------------------------------------------- */

  const enabledModules = await getTenantEnabledModules(tenant.id);

  if (!enabledModules.includes(BOOKINGS_KEY)) {
    const { rows: bookingCountRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM orders
        WHERE "tenantId" = $1
          AND LOWER(COALESCE(mode, '')) IN
              ('booking', 'appointment', 'reservation')
      `,
      [tenant.id],
    );

    const hasExistingBookings = Number(bookingCountRows[0]?.count || 0) > 0;

    if (!hasExistingBookings) {
      return err(
        "Bookings are not enabled for this business yet.",
        403,
        "feature_required",
      );
    }
  }

  if (!tenant.whatsappNumber) {
    return err("business WhatsApp number is not configured", 400);
  }

  /* -------------------------------------------------------
  CHECK BOOKING AVAILABILITY
  ------------------------------------------------------- */

  const scheduledDate = new Date(scheduledAt);

  if (Number.isNaN(scheduledDate.getTime())) {
    return err("invalid scheduledAt", 400);
  }

  /*
   * Current capacity:
   * 1 booking per slot, where the slot length follows the tenant's
   * average preparation/service time (prepTimeMins).
   */
  const slotStart = scheduledDate;
  const slotMinutes = Math.min(
    120,
    Math.max(15, Number(tenant.prepTimeMins || 15)),
  );
  const slotEnd = new Date(scheduledDate.getTime() + slotMinutes * 60 * 1000);

  /*
   * scheduledAt is stored as naive-local text ("YYYY-MM-DDTHH:mm:ss").
   * Compare against the same shape - UTC ISO strings would shift the
   * window by the server's timezone offset and silently miss overlaps.
   */
  const naiveLocal = (date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-") +
    "T" +
    [
      String(date.getHours()).padStart(2, "0"),
      String(date.getMinutes()).padStart(2, "0"),
      String(date.getSeconds()).padStart(2, "0"),
    ].join(":");

  const windowStart = naiveLocal(slotStart);

  const windowEnd = naiveLocal(slotEnd);

  /*
   * Resource-aware availability.
   *
   * A specific resource: only that resource's bookings block the slot.
   * No resource chosen: the slot is blocked only when EVERY active
   * resource is already booked (guests without a preference can still
   * get in while any table/room is free).
   */
  /*
   * Optional staff preference: the customer can request a specific team
   * member only where Team & Staff switched that on, and only an active user
   * of this tenant can be attached to the booking.
   */
  let validatedStaffId = null;

  if (staffId && resolveTeamSettings(tenant).showStaffPreference) {
    const { rows: staffRows } = await db.query(
      `
        SELECT id FROM users
        WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
        LIMIT 1
      `,
      [String(staffId), tenant.id],
    );

    if (!staffRows.length) {
      return err("Selected staff member is not available", 400);
    }

    validatedStaffId = staffRows[0].id;
  }

  /*
   * A booking may claim several resources (several rooms, a room plus
   * parking). Every submitted id must belong to this tenant and be active;
   * the first one remains the primary resource for older readers.
   */
  let selectedResources = [];
  let validatedResourceIds = [];
  let validatedResourceId = null;
  let validatedResourceQuantities = {};

  if (requestedSelections.length > 0) {
    const { rows: resourceRows } = await db.query(
      `
        SELECT id, name, price, "stockQty"
        FROM resources
        WHERE "tenantId" = $1
          AND "isActive" = true
          AND id = ANY($2::text[])
      `,
      [tenant.id, requestedResourceIds],
    );

    if (resourceRows.length !== requestedSelections.length) {
      return err("Selected resource is not available", 400);
    }

    const byId = new Map(resourceRows.map((row) => [row.id, row]));

    for (const selection of requestedSelections) {
      const resource = byId.get(selection.id);
      const stockQty = Math.max(1, Number(resource?.stockQty || 1) || 1);

      if (selection.quantity > stockQty) {
        return err(
          `Only ${stockQty} ${resource?.name || "resource"} can be booked`,
          400,
        );
      }

      selectedResources.push({
        ...resource,
        quantity: selection.quantity,
        stockQty,
      });
    }

    validatedResourceIds = selectedResources.map((row) => row.id);
    validatedResourceQuantities = Object.fromEntries(
      selectedResources.map((row) => [row.id, row.quantity]),
    );
    validatedResourceId = validatedResourceIds[0] || null;
  }

  /*
   * Load overlap state.
   *
   * Two models live here:
   *   - Slot bookings (table/spot/appointment): a resource is free unless
   *     an overlapping booking already occupies the slot window.
   *   - Stays (hotel/guest house): the room is blocked for every night in
   *     [checkIn, checkOut), and a resource row carries `stockQty` identical
   *     rooms, so up to that many stays may overlap.
   *
   * No resource chosen: guests can still get in while any table/room is
   * free, so no hard overlap check applies (resources are assigned by
   * the business once the request lands).
   */
  let overlappingBookings = [];

  let stayNights = null;

  if (isStay) {
    /* Check-in is the date part of scheduledAt; check-out is its own date. */
    const checkIn = String(scheduledAt).slice(0, 10);

    const inDate = new Date(`${checkIn}T00:00:00`);

    const outDate = new Date(`${checkOutDate}T00:00:00`);

    if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) {
      return err("invalid check-in or check-out date", 400);
    }

    stayNights = Math.round((outDate.getTime() - inDate.getTime()) / 86400000);

    if (stayNights < 1) {
      return err("check-out must be after check-in", 400);
    }

    if (validatedResourceIds.length > 0) {
      /*
       * Check every chosen room, not just the primary one. `SELECT 1 WHERE
       * (...)` returns no rows while stock remains and one row once the room
       * is sold out for any night in [checkIn, checkOut).
       */
      for (const selection of selectedResources) {
        const { rows } = await db.query(
          `
            SELECT 1
            WHERE (
              COALESCE(
                (SELECT "stockQty" FROM resources WHERE id = $2 LIMIT 1),
                1
              ) < $5
              OR COALESCE(
                (SELECT "stockQty" FROM resources WHERE id = $2 LIMIT 1),
                1
              ) < (
                SELECT COALESCE(SUM(units), 0)::int
                FROM (
                  SELECT COALESCE(br.quantity, 1)::int AS units
                  FROM orders o
                  JOIN booking_resources br
                    ON br."bookingId" = o."bookingId"
                   AND br."tenantId" = o."tenantId"
                  WHERE o."tenantId" = $1
                    AND o.mode = 'booking'
                    AND br."resourceId" = $2
                    AND o.status NOT IN ('cancelled')
                    AND LEFT(o."scheduledAt", 10) < $3
                    AND COALESCE(
                          o."checkOut",
                          (LEFT(o."scheduledAt", 10)::date + 1)::text
                        ) > $4

                  UNION ALL

                  SELECT COALESCE(
                    (o.customer->'resourceQuantities'->>$2)::int,
                    1
                  )::int AS units
                  FROM orders o
                  WHERE o."tenantId" = $1
                    AND o.mode = 'booking'
                    AND o."resourceId" = $2
                    AND o.status NOT IN ('cancelled')
                    AND LEFT(o."scheduledAt", 10) < $3
                    AND COALESCE(
                          o."checkOut",
                          (LEFT(o."scheduledAt", 10)::date + 1)::text
                        ) > $4
                    AND (
                      o."bookingId" IS NULL
                      OR NOT EXISTS (
                        SELECT 1
                        FROM booking_resources legacy_br
                        WHERE legacy_br."bookingId" = o."bookingId"
                          AND legacy_br."tenantId" = o."tenantId"
                      )
                    )
                ) booked
              )
            )
          `,
          [
            tenant.id,
            selection.id,
            checkOutDate,
            checkIn,
            selection.quantity,
          ],
        );

        if (rows.length > 0) {
          overlappingBookings = rows;
          break;
        }
      }
    } else {
      /* No room picked: fall back to the whole room pool's stock. */
      const { rows } = await db.query(
        `
          SELECT 1
          WHERE (
            SELECT COALESCE(SUM("stockQty"), 0)::int
            FROM resources
            WHERE "tenantId" = $1 AND "isActive" = true
          ) <= (
            SELECT COALESCE(SUM(units), 0)::int
            FROM (
              SELECT COALESCE(br.quantity, 1)::int AS units
              FROM orders o
              JOIN booking_resources br
                ON br."bookingId" = o."bookingId"
               AND br."tenantId" = o."tenantId"
              WHERE o."tenantId" = $1
                AND o.mode = 'booking'
                AND o.status NOT IN ('cancelled')
                AND LEFT(o."scheduledAt", 10) < $2
                AND COALESCE(
                      o."checkOut",
                      (LEFT(o."scheduledAt", 10)::date + 1)::text
                    ) > $3

              UNION ALL

              SELECT COALESCE(
                (o.customer->'resourceQuantities'->>(o."resourceId"))::int,
                1
              )::int AS units
              FROM orders o
              WHERE o."tenantId" = $1
                AND o.mode = 'booking'
                AND o."resourceId" IS NOT NULL
                AND o.status NOT IN ('cancelled')
                AND LEFT(o."scheduledAt", 10) < $2
                AND COALESCE(
                      o."checkOut",
                      (LEFT(o."scheduledAt", 10)::date + 1)::text
                    ) > $3
                AND (
                  o."bookingId" IS NULL
                  OR NOT EXISTS (
                    SELECT 1
                    FROM booking_resources legacy_br
                    WHERE legacy_br."bookingId" = o."bookingId"
                      AND legacy_br."tenantId" = o."tenantId"
                  )
                )
            ) booked
          )
        `,
        [tenant.id, checkOutDate, checkIn],
      );

      overlappingBookings = rows;
    }
  } else if (selectedResources.length > 0) {
    /*
     * Slot bookings also respect per-resource stock. One booking may claim
     * two of the same table/chair, so both the stock check and the overlap
     * count have to use unit quantities rather than row counts.
     */
    for (const selection of selectedResources) {
      const { rows } = await db.query(
        `
          SELECT 1
          WHERE (
            COALESCE(
              (SELECT "stockQty" FROM resources WHERE id = $2 LIMIT 1),
              1
            ) < $5
            OR COALESCE(
              (SELECT "stockQty" FROM resources WHERE id = $2 LIMIT 1),
              1
            ) <= (
              SELECT COALESCE(SUM(units), 0)::int
              FROM (
                SELECT COALESCE(br.quantity, 1)::int AS units
                FROM orders o
                JOIN booking_resources br
                  ON br."bookingId" = o."bookingId"
                 AND br."tenantId" = o."tenantId"
                WHERE o."tenantId" = $1
                  AND o.mode = 'booking'
                  AND br."resourceId" = $2
                  AND o.status NOT IN ('cancelled')
                  AND o."scheduledAt" >= $3
                  AND o."scheduledAt" < $4

                UNION ALL

                SELECT COALESCE(
                  (o.customer->'resourceQuantities'->>$2)::int,
                  1
                )::int AS units
                FROM orders o
                WHERE o."tenantId" = $1
                  AND o.mode = 'booking'
                  AND o."resourceId" = $2
                  AND o.status NOT IN ('cancelled')
                  AND o."scheduledAt" >= $3
                  AND o."scheduledAt" < $4
                  AND (
                    o."bookingId" IS NULL
                    OR NOT EXISTS (
                      SELECT 1
                      FROM booking_resources legacy_br
                      WHERE legacy_br."bookingId" = o."bookingId"
                        AND legacy_br."tenantId" = o."tenantId"
                    )
                  )
              ) booked
            )
          )
        `,
        [
          tenant.id,
          selection.id,
          windowStart,
          windowEnd,
          selection.quantity,
        ],
      );

      if (rows.length > 0) {
        overlappingBookings = rows;
        break;
      }
    }
  } else {
    const { rows: resourceCountRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM resources
        WHERE "tenantId" = $1 AND "isActive" = true
      `,
      [tenant.id],
    );

    const resourceCount = Number(resourceCountRows[0]?.count || 0);

    if (resourceCount === 0) {
      const { rows } = await db.query(
        `
          SELECT id
          FROM orders
          WHERE "tenantId" = $1
            AND mode = 'booking'
            AND "scheduledAt" >= $2
            AND "scheduledAt" < $3
          LIMIT 1
        `,
        [tenant.id, windowStart, windowEnd],
      );

      overlappingBookings = rows;
    } else {
      /*
       * Slot is full only when every active resource is booked.
       */
      const { rows } = await db.query(
        `
          SELECT 1
          WHERE (
            SELECT COALESCE(SUM("stockQty"), 0)::int
            FROM resources
            WHERE "tenantId" = $1 AND "isActive" = true
          )
          <= (
            SELECT COALESCE(SUM(units), 0)::int
            FROM (
              SELECT COALESCE(br.quantity, 1)::int AS units
              FROM orders o
              JOIN booking_resources br
                ON br."bookingId" = o."bookingId"
               AND br."tenantId" = o."tenantId"
              WHERE o."tenantId" = $1
                AND o.mode = 'booking'
                AND o.status NOT IN ('cancelled')
                AND o."scheduledAt" >= $2
                AND o."scheduledAt" < $3

              UNION ALL

              SELECT COALESCE(
                (o.customer->'resourceQuantities'->>(o."resourceId"))::int,
                1
              )::int AS units
              FROM orders o
              WHERE o."tenantId" = $1
                AND o.mode = 'booking'
                AND o."resourceId" IS NOT NULL
                AND o.status NOT IN ('cancelled')
                AND o."scheduledAt" >= $2
                AND o."scheduledAt" < $3
                AND (
                  o."bookingId" IS NULL
                  OR NOT EXISTS (
                    SELECT 1
                    FROM booking_resources legacy_br
                    WHERE legacy_br."bookingId" = o."bookingId"
                      AND legacy_br."tenantId" = o."tenantId"
                  )
                )
            ) booked
          )
        `,
        [tenant.id, windowStart, windowEnd],
      );

      overlappingBookings = rows;
    }
  }

  if (overlappingBookings.length > 0) {
    return err(
      isStay
        ? "These rooms are no longer available for the selected dates. Please choose another room or dates."
        : "This time slot is no longer available. Please choose another time.",
      409,
    );
  }

  /* -------------------------------------------------------
    VALIDATION
  ------------------------------------------------------- */

  if (!tenantSlug || !customer?.phone || !scheduledAt) {
    return err("missing required booking fields", 400);
  }

  /*
   * The same canonical phone the order path stores. Bookings live in the
   * orders table and are read back by the customer's own history tab, so a
   * booking written with the raw typed string was just as unreachable from
   * that history as a mis-linked order.
   */
  const customerPhone = normalizePhone(customer.phone);

  if (!customerPhone) {
    return err("invalid phone number", 400);
  }

  const typedName = String(customer.name || "").trim();

  /*
   * The signed-in customer, resolved from the storefront's JWT - never from a
   * raw customerId in the body. Also gates wallet payment and loyalty
   * crediting further down, so it is read once, here.
   */
  let jwtCustomerId = null;
  let jwtPhone = null;
  let jwtName = null;

  const authHeader = request.headers.get("authorization") || "";

  if (authHeader.startsWith("Bearer ")) {
    const payload = verifyToken(authHeader.slice(7));

    if (payload?.role === "customer" && payload.customerId) {
      jwtCustomerId = payload.customerId;
      jwtPhone = normalizePhone(payload.phone);
      jwtName = payload.name || null;
    }
  }

  /*
   * Resolve who this booking belongs to BEFORE normalizing the customer
   * block, because the name this order is filed under is decided here and
   * `normalizedCustomer` is what carries it into the orders row.
   *
   * Same identity rules as POST /api/checkout, and for the same reason. A
   * booking lands in the orders table, is credited with loyalty points, can
   * spend a membership balance and can draw on a wallet - all keyed to the
   * phone number. So without this gate, booking is simply the way around the
   * checkout OTP: book a table under somebody else's number and their
   * history, points and membership all move. Both order-creating paths have
   * to agree, or the stricter one is theatre.
   */
  const bookingAccount = await findCustomerByPhone({
    tenantId: tenant.id,
    phone: customerPhone,
  });

  if (!jwtCustomerId && bookingAccount) {
    return err(
      "Please verify the OTP sent to this number to continue",
      409,
      "otp_required",
    );
  }

  /*
   * A verified token and the typed number must be the same person - see the
   * matching block in app/api/(public)/checkout/route.js. Here it matters
   * more: the phone is also how the membership discount is scoped, so a
   * mismatch would silently decide whether the member's plan applies.
   */
  if (jwtCustomerId && jwtPhone && jwtPhone !== customerPhone) {
    return err(
      "You are signed in with a different number. Use your own number, or sign out to book with another one.",
      409,
      "phone_mismatch",
    );
  }

  /*
   * The name is a label on the phone, not part of the identity. The form asks
   * for it only when the number is new, so a repeat customer submits none and
   * it comes from the account instead.
   */
  const resolvedName = typedName || bookingAccount?.name || jwtName || "";

  if (!resolvedName) {
    return err("Please enter your name", 400, "name_required");
  }

  const allowedBookingTypes = ["table", "spot", "appointment", "delivery", "room", "reservation"];

  if (bookingType && !allowedBookingTypes.includes(bookingType)) {
    return err("invalid booking type", 400);
  }

  /*
   * One stay snapshot for the whole record chain. Dates, counts and rooms all
   * come from validated/server-side values where possible; only descriptive
   * extras (resource names from the submitted payload) are taken from input,
   * and even those are replaced by the tenant's own resource names below.
   */
  const stayPayload = stay && typeof stay === "object" ? stay : {};

  const stayDetails = isStay
    ? normalizeStayDetails({
        ...stayPayload,
        checkIn: String(scheduledAt).slice(0, 10),
        checkOut: checkOutDate,
        nights: stayNights,
        guests: stayPayload.guests ?? customer.guests,
        rooms: stayPayload.rooms ?? rooms,
        resourceIds: validatedResourceIds,
        resourceNames: selectedResources.map((resource) => resource.name),
        resourceQuantities: validatedResourceQuantities,
        checkInTime: stayTimes.checkIn,
        checkOutTime: stayTimes.checkOut,
      })
    : null;

  /* -------------------------------------------------------
    NORMALIZE CUSTOMER
  ------------------------------------------------------- */

  const normalizedCustomer = {
    name: resolvedName,
    phone: customerPhone,

    /*
     * Guest count is stored in customer JSON.
     */
    guests:
      customer.guests !== undefined && customer.guests !== null
        ? Number(customer.guests)
        : stayDetails?.guests ?? null,

    address: customer.address || "",
    tableNumber: customer.tableNumber || "",
    googleMapsUrl: customer.googleMapsUrl || "",

    /*
     * How many units of each resource the guest booked. Availability and
     * pricing both read this snapshot, so every later surface agrees.
     */
    ...(Object.keys(validatedResourceQuantities).length > 0
      ? { resourceQuantities: validatedResourceQuantities }
      : {}),

    /*
     * Customer, business, POS and notification views all read this one
     * snapshot instead of re-deriving stay details from separate columns.
     */
    ...(stayDetails ? { stay: stayDetails } : {}),
  };

  /* -------------------------------------------------------
    VALIDATE GUEST COUNT
  ------------------------------------------------------- */

  if (
    normalizedCustomer.guests !== null &&
    (!Number.isInteger(normalizedCustomer.guests) ||
      normalizedCustomer.guests < 1)
  ) {
    return err("guest count must be at least 1", 400);
  }

  /* -------------------------------------------------------
    BOOKING ID
  ------------------------------------------------------- */

  const bookingId = uuid();

  /*
   * Store the selected service as an ORDER LINE, in the same shape every
   * other order path writes - `{ name, qty, unitPrice }` (see
   * lib/order-items.js).
   *
   * It used to store the submitted service verbatim:
   *
   *   { id, name, price, duration }
   *
   * with no `qty` and no `unitPrice`. Nothing failed loudly. The
   * customer's history printed "undefined × Haircut & Styling", the
   * business side recomputed the subtotal as ₹0 from the absent fields,
   * read "nothing owing" and completed the appointment - invoice, stock
   * and loyalty included - the moment the owner opened it. `qty: 1`
   * matters as much as the price: a booking IS one service.
   *
   * `price` is kept alongside `unitPrice` because older readers fall
   * back to it, and `duration` because the calendar reads it.
   */
  const submittedServicePrice = service
    ? Math.max(0, Number(service.price || service.unitPrice || 0) || 0)
    : 0;

  /*
   * Tenant resource prices are authoritative. A stale client price (or a
   * manipulated one) must not decide what the guest pays. Each resource line
   * carries its own count, so "two of this room for three nights" prices as
   * qty 2 × unit price (nightly rate × nights).
   */
  const stayMultiplier = isStay ? Math.max(1, stayNights || 1) : 1;

  const stayLabel = stayDetails
    ? formatStaySummary(stayDetails, { includeTimes: true }) || null
    : null;

  const resourceLines = selectedResources
    .map((resource) => {
      const nightly = Math.max(0, Number(resource.price || 0) || 0);
      const unitPrice = nightly * stayMultiplier;

      return {
        id: null,
        resourceId: resource.id,
        name: String(resource.name || "Resource").trim(),
        qty: resource.quantity,
        quantity: resource.quantity,
        unitPrice,
        price: unitPrice * resource.quantity,
        duration: null,
        variantLabel: isStay ? stayLabel : null,
      };
    })
    .filter((line) => line.unitPrice > 0);

  const resourceCharge = resourceLines.reduce(
    (sum, line) => sum + line.unitPrice * line.qty,
    0,
  );

  /*
   * The customer's combined variant choice ("Duration: 60 min | Style:
   * Curly") and any add-ons, when the service offered them. Kept on the
   * single booking line so the customer's history and the business's order
   * view can show them.
   */
  const serviceVariant = service
    ? isStay && stayDetails
      ? stayLabel
      : String(service.variantLabel || "").trim() || null
    : null;

  const serviceAddons = service && Array.isArray(service.addons)
    ? service.addons
        .map((addon) => ({
          name: String(addon?.name || "").trim(),
          price: Math.max(0, Number(addon?.price || 0) || 0),
        }))
        .filter((addon) => addon.name)
    : [];

  /*
   * A priced resource replaces the client's room placeholder on a stay. For
   * other booking types the service line stays intact and any resource
   * charge is added beside it.
   */
  const serviceLine =
    service && !(isStay && resourceLines.length > 0)
      ? [
          {
            id: service.id || null,
            name: String(service.name || service.title || "Service").trim(),
            qty: 1,
            unitPrice: submittedServicePrice,
            price: submittedServicePrice,
            duration: service.duration ?? service.durationMinutes ?? null,
            variantLabel: serviceVariant,
            variantKey: service.variantKey || null,
            variantOptionIds: service.variantOptionIds || {},
            addonIds: service.addonIds || [],
            ...(serviceAddons.length > 0 ? { addons: serviceAddons } : {}),
          },
        ]
      : [];

  const bookingItems = [...serviceLine, ...resourceLines];

  /*
   * Bookings do not have an order total in the checkout sense - the
   * amount is what the booking costs, held for reference and for the bill
   * the business settles against.
   */
  const serviceLineCharge = serviceLine.reduce(
    (sum, line) => sum + line.unitPrice * line.qty,
    0,
  );

  const total = serviceLineCharge + resourceCharge;

  /* Kept as an alias so the membership and WhatsApp sections below keep
     reading the authoritative total. */
  const servicePrice = total;

  /* -------------------------------------------------------
    CUSTOMER CAPTURE + MEMBERSHIP DISCOUNT

    Bookings feed the customer directory too, and members get their
    plan discount on the service price. Optional wallet payment is
    limited to logged-in accounts, whose customer JWT is resolved
    here (never trusting a raw customerId from the body).
  ------------------------------------------------------- */

  const bookingCustomerId = await ensureCustomerRecord({
    tenantId: tenant.id,
    phone: customerPhone,
    name: resolvedName,
    email: customer.email || null,
    source: "booking",
    verified: Boolean(jwtCustomerId),
  });

  let membershipApplied = null;

  let membershipDiscount = 0;

  let membershipPlanId = null;

  let membershipRunId = null;

  let membershipItems = [];

  let membershipEligibleAmount = 0;

  let payable = total;

  if (bookingCustomerId && total > 0) {
    const modules = await getTenantEnabledModules(tenant.id);

    if (modules.includes("membership")) {
      /*
       * Opt-in by default: the discount is only computed when the
       * member agreed to deduct from their membership balance
       * (applyMembership). Scope-aware: the plan's applicable
       * products/categories decide whether THIS service is
       * discounted, and usage limits are enforced before the booking
       * is accepted. Declined memberships are still tagged so the
       * payment details can show "Membership not applied".
       */
      const result = await applyMembershipDiscount({
        tenantId: tenant.id,
        customerId: bookingCustomerId,
        items: service
          ? [
              {
                productId: service.id || "",
                name: service.name || "",
                qty: 1,
                unitPrice: servicePrice,
              },
            ]
          : [],
        applyMembership: body.applyMembership === true,
      });

      membershipApplied = result.membershipApplied;

      membershipDiscount = result.membershipDiscount;

      membershipPlanId = result.membershipPlanId;

      membershipRunId = result.membershipId;

      membershipItems = result.membershipItems;

      membershipEligibleAmount = result.membershipEligibleAmount;

      payable = Math.max(0, total - membershipDiscount);
    }
  }

  /* -------------------------------------------------------
    WALLET PAYMENT (optional)

    Logged-in members can settle part of the discounted booking
    amount from their wallet balance. The debit happens before
    the booking row is written; a failure aborts the booking so
    nothing is half-charged. Cancellations refund the wallet via
    the business orders route (reverseMembershipUsage + refund).
  ------------------------------------------------------- */

  let walletApplied = 0;

  let walletBalanceAfter = null;

  let couponBonusApplied = 0;

  if (jwtCustomerId && payable > 0) {
    const hasWallet = await tenantHasWallet(tenant.id);

    if (hasWallet) {
      const requestedWallet = Math.max(0, Number(body.walletApplied || 0));

      /*
       * A redeemer customer's signup bonus pays for their booking without
       * them touching a toggle - it is credited at bind time, so leaving it
       * in the wallet here is what strands the reward. Only the bonus is
       * applied, never the whole balance: a wallet mixes this reward with
       * the customer's own topped-up cash, and spending that unasked is not
       * what "use the coupon bonus" means.
       *
       * Clamped to the balance actually held, because the bonus and the
       * balance can disagree (an admin adjustment can take a wallet negative
       * while the coupon still reads as held) and a debit failure here must
       * never block the booking. `couponBonusOptOut` is the storefront's
       * "don't apply my bonus".
       */
      const heldBonus = body.couponBonusOptOut
        ? null
        : await getHeldRedeemerBonus(tenant.id, jwtCustomerId);

      if (heldBonus) {
        const available = await getCustomerWalletBalance({
          tenantId: tenant.id,
          customerId: jwtCustomerId,
          db,
        });

        couponBonusApplied = Math.min(heldBonus.amount, available);
      }

      walletApplied = Math.min(
        Math.max(requestedWallet, couponBonusApplied),
        payable,
      );

      /* What the bonus actually contributed, which is less than the bonus
         when the booking costs less than the bonus. */
      couponBonusApplied = Math.min(couponBonusApplied, walletApplied);

      if (walletApplied > 0) {
        const result = await applyWalletTransaction({
          tenantId: tenant.id,
          customerId: jwtCustomerId,
          type: "debit",
          amount: walletApplied,
          reason: "Booking payment",
          orderId: bookingId,
        });

        if (!result.ok) {
          return err(result.error || "Wallet payment failed", 400);
        }

        walletBalanceAfter = result.balance;
      }

      /* Stop offering the bonus now that it has been drawn, so the next
         booking cannot quietly take the customer's own topped-up cash while
         calling it the reward. */
      if (heldBonus && couponBonusApplied > 0) {
        await applyRedeemerBonusToOrder({
          tenantId: tenant.id,
          couponId: heldBonus.couponId,
          amount: couponBonusApplied,
          db,
        });
      }
    }
  }

  /* -------------------------------------------------------
    CREATE BOOKING + ORDER

    The booking is the time-bound claim on one or more resources; the order
    is the bill. Creating both keeps the resource join table authoritative
    for multi-room selections while every existing order reader keeps working
    through the single primary resource and `bookingId` link.
  ------------------------------------------------------- */

  const resourceBookingId = `booking_${bookingId}`;

  const bookingRecord = await createBooking(db, {
    id: resourceBookingId,
    tenantId: tenant.id,
    tenantSlug,
    customerId: bookingCustomerId,
    customer: normalizedCustomer,
    resourceId: validatedResourceId,
    resourceIds: validatedResourceIds,
    resourceQuantities: validatedResourceQuantities,
    assignedStaffId: validatedStaffId,
    scheduledAt,
    checkOut: checkOutDate,
    nights: stayNights,
    guests: normalizedCustomer.guests,
    status: "pending",
    source: "online",
    bookingType,
    notes: notes || null,
    occasion: occasion || null,
    paymentAmount: String(payable || 0),
    paymentTotal: String(total || 0),
  });

  if (!bookingRecord) {
    throw new Error("Booking record could not be created");
  }

  await db.query(
    `
     INSERT INTO orders (
       id,
       "tenantId",
       "tenantSlug",
       "customerId",
       customer,
       mode,
       "scheduledAt",
       "checkOut",
       nights,
       occasion,
       "cakeMessage",
       notes,
       items,
       subtotal,
       "deliveryFee",
       total,
       status,
       "resourceId",
       "assignedStaffId",
       "membershipDiscount",
       "membershipPlanId",
       "membershipId",
       "membershipApplied",
       "membershipItems",
       "membershipEligibleAmount",
       "walletApplied",
       "createdAt",
       "bookingId"
     )
     VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,
       $9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,
       $28
     )
   `,
    [
      bookingId,
      tenant.id,
      tenantSlug,
      bookingCustomerId,
      jsonValue(normalizedCustomer),

      /*
       * Keep booking separate from normal checkout.
       */
      "booking",

      scheduledAt,
      checkOutDate,
      stayNights,
      occasion || null,
      null,
      notes || null,

      jsonValue(bookingItems),

      total,
      0,
      payable,

      "pending",

      validatedResourceId,

      validatedStaffId,

      membershipDiscount,

      membershipPlanId,

      membershipRunId,

      membershipApplied,

      jsonValue(membershipItems),

      membershipEligibleAmount,

      walletApplied,

      new Date().toISOString(),

      bookingRecord.id,
    ],
  );

  /*
   * Membership usage is NOT recorded here - the discounted amount is
   * consumed from the member's balance only when the booking is marked
   * completed (see business/orders/[id] PATCH), then shown in the
   * payment details ("Paid via membership amount").
   */

  /* -------------------------------------------------------
    AUDIT TRAIL - online booking created
  ------------------------------------------------------- */

  await logOrderEvent({
    tenantId: tenant.id,
    orderId: bookingId,
    eventType: "created",
    summary: `Online booking created (${bookingType})`,
    detail: {
      mode: "booking",
      bookingType,
      scheduledAt: scheduledAt || null,
      checkOut: checkOutDate || null,
      nights: stayNights,
      customerId: bookingCustomerId || null,
      resourceId: validatedResourceId || null,
      resourceIds: validatedResourceIds,
      resourceQuantities: validatedResourceQuantities,
      bookingId: bookingRecord.id,
      stay: stayDetails,
      assignedStaffId: validatedStaffId || null,
      total,
      payable,
    },
  });

  const [staffNameRows] = await Promise.all([
    validatedStaffId
      ? db.query(
          `
            SELECT name
              FROM users
             WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
             LIMIT 1
          `,
          [validatedStaffId, tenant.id],
        )
      : Promise.resolve({ rows: [] }),
  ]);
  const selectedResourceName = selectedResources.length
    ? selectedResources.map((resource) => resource.name).join(", ")
    : null;
  const selectedStaffName = staffNameRows.rows[0]?.name || null;
  const staySummary = stayDetails
    ? formatStaySummary(stayDetails, { includeTimes: true })
    : null;
  const customerName = normalizedCustomer?.name || "Walk-in";
  const bookingTypeLabels = {
    table: "Table reservation",
    spot: "Spot reservation",
    appointment: "Appointment",
    delivery: "Scheduled delivery",
    room: "Room booking",
    reservation: "Reservation",
  };
  const bookingTypeLabel =
    bookingTypeLabels[bookingType] || "Booking";
  const bookingRef = bookingId.slice(0, 8).toUpperCase();
  const notificationItems = (bookingItems || []).map((item) => ({
    qty: Number(item.qty) || 1,
    name: String(item.name || "Service"),
    variantLabel: item.variantLabel || null,
    duration: item.duration || null,
    addons: Array.isArray(item.addons)
      ? item.addons.map((addon) => ({
          name: String(addon.name || ""),
          price: Number(addon.price) || 0,
        }))
      : [],
    price: Number(item.unitPrice ?? item.price) || 0,
  }));
  const bookingSummary = [
    `#${bookingRef}`,
    bookingTypeLabel,
    notificationItems.map((item) => item.name).filter(Boolean).join(", "),
    scheduledAt ? formatDateTime(scheduledAt) : null,
    staySummary || null,
    selectedResourceName ? `Space ${selectedResourceName}` : null,
    selectedStaffName ? `Team member ${selectedStaffName}` : null,
    normalizedCustomer.tableNumber
      ? `Table ${normalizedCustomer.tableNumber}`
      : null,
    `₹${Number(payable).toFixed(0)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  // Only storefront bookings linked to a customer produce an owner alert.
  if (bookingCustomerId) {
    await createNotification(tenant.id, {
      type: "booking",
      orderId: bookingId,
      title: `${customerName} · ${notificationItems[0]?.name || bookingTypeLabel} · New booking #${bookingRef}`,
      body: [
        bookingTypeLabel,
        notificationItems
          .map((item) => {
            const choices = [
              item.name,
              item.variantLabel,
              item.addons.map((addon) => addon.name).filter(Boolean).join(", "),
            ].filter(Boolean);
            return choices.join(" · ");
          })
          .filter(Boolean)
          .join("; "),
        scheduledAt ? formatDateTime(scheduledAt) : null,
        staySummary || null,
        `Space: ${selectedResourceName || "Any"}`,
        `Team member: ${selectedStaffName || "Any"}`,
        normalizedCustomer.tableNumber
          ? `Table: ${normalizedCustomer.tableNumber}`
          : null,
        notes ? `Note: ${String(notes).trim()}` : null,
        `Total ₹${Number(payable).toFixed(0)}`,
      ]
        .filter(Boolean)
        .join(" · "),
      link: `/business/orders?view=pos&orderId=${bookingId}`,
      meta: {
        customer: customerName,
        space: selectedResourceName || "Any",
        teamMember: selectedStaffName || "Any",
        mode: "booking",
        bookingType: bookingTypeLabel,
        bookingRef,
        bookingId: bookingRecord.id,
        checkOut: isStay ? checkOutDate : null,
        nights: isStay ? stayNights : null,
        guests: normalizedCustomer.guests,
        stay: stayDetails,
        resourceIds: validatedResourceIds,
        resourceQuantities: validatedResourceQuantities,
        tableNumber: normalizedCustomer.tableNumber || null,
        occasion: occasion || null,
        notes: notes ? String(notes).trim() : null,
        total: payable,
        when: scheduledAt ? formatDateTime(scheduledAt) : bookingType,
        items: notificationItems.slice(0, 8),
        itemsCount: notificationItems.length,
      },
    });
  }

  if (bookingCustomerId) {
    await createCustomerNotification(tenant.id, bookingCustomerId, {
      orderId: bookingId,
      type: "booking",
      title: "Booking requested",
      body: bookingSummary,
      link: `/account/order/${bookingId}`,
    });

    if (walletApplied > 0) {
      await createCustomerNotification(tenant.id, bookingCustomerId, {
        orderId: bookingId,
        type: "payment",
        title: "Wallet payment applied",
        body: `₹${walletApplied.toFixed(0)} applied to your booking.`,
        link: `/account/order/${bookingId}`,
      });
    }
  }

  /* -------------------------------------------------------
    WHATSAPP MESSAGE
  ------------------------------------------------------- */

  const lines = [];

  lines.push(`📅 *New Booking #${bookingId.slice(0, 8).toUpperCase()}*`);

  lines.push("");

  lines.push(`👋 *Hi ${tenant.name}!*`);

  lines.push("");

  /* -------------------------------------------------------
    BOOKING TYPE
  ------------------------------------------------------- */

  const bookingTypeMap = {
    table: {
      label: "Table Reservation",
      icon: "🪑",
    },

    spot: {
      label: "Spot Reservation",
      icon: "📍",
    },

    appointment: {
      label: "Appointment",
      icon: "💆",
    },

    meal: {
      label: "Meal Planning",
      icon: "🍱",
    },

    room: {
      label: "Room Booking",
      icon: "🏨",
    },

    reservation: {
      label: "Reservation",
      icon: "🏨",
    },

    scheduled_order: {
      label: "Scheduled Order",
      icon: "🛵",
    },
  };

  const type = bookingTypeMap[bookingType] || bookingTypeMap.table;

  lines.push(`${type.icon} *Booking:* ${type.label}`);

  /* -------------------------------------------------------
    DATE / TIME
  ------------------------------------------------------- */

  lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAt)}`);

  /* -------------------------------------------------------
    STAY (check-out / nights)
  ------------------------------------------------------- */

  if (isStay) {
    if (checkOutDate) {
      lines.push(`🏨 *Check-out:* ${checkOutDate}`);
    }

    if (stayNights) {
      lines.push(`🌙 *Nights:* ${stayNights}`);
    }

    if (stayDetails?.rooms) {
      lines.push(`🚪 *Rooms:* ${stayDetails.rooms}`);
    }

    if (stayDetails?.checkInTime || stayDetails?.checkOutTime) {
      lines.push(
        `🕐 *Stay times:* check-in ${formatTimeShort(stayTimes.checkIn)} · check-out ${formatTimeShort(stayTimes.checkOut)}`,
      );
    }
  }

  /* -------------------------------------------------------
    RESOURCE (room / table)
  ------------------------------------------------------- */

  if (validatedResourceIds.length > 0) {
    lines.push(
      `🚪 *${validatedResourceIds.length === 1 ? "Room" : "Rooms"}:* ${selectedResourceName}`,
    );
  }

  /* -------------------------------------------------------
    GUESTS
  ------------------------------------------------------- */

  if (normalizedCustomer.guests !== null && normalizedCustomer.guests > 0) {
    lines.push(`👥 *Guests:* ${normalizedCustomer.guests}`);
  }

  /* -------------------------------------------------------
    TABLE NUMBER
  ------------------------------------------------------- */

  /*
   * Only include table number if the customer explicitly
   * supplied one.
   */
  if (normalizedCustomer.tableNumber) {
    lines.push(`🪑 *Table Number:* ${normalizedCustomer.tableNumber}`);
  }

  /* -------------------------------------------------------
    SERVICE
  ------------------------------------------------------- */

  if (service?.name) {
    lines.push("");

    lines.push("💆 *Selected Service*");

    lines.push(`🔹 *${service.name}*`);

    if (serviceVariant) {
      lines.push(`   🏷️ ${serviceVariant}`);
    }

    if (serviceAddons.length > 0) {
      lines.push(
        `   ➕ ${serviceAddons
          .map((addon) =>
            addon.price
              ? `${addon.name} (+₹${addon.price.toLocaleString("en-IN")})`
              : addon.name,
          )
          .join(", ")}`,
      );
    }

    if (service.serviceType) {
      lines.push(`   👤 ${service.serviceType}`);
    }

    if (servicePrice > 0) {
      lines.push(`   💰 ₹${servicePrice.toLocaleString("en-IN")}`);
    }
  }

  /* -------------------------------------------------------
    OCCASION
  ------------------------------------------------------- */

  if (occasion) {
    lines.push("");

    lines.push(`🎉 *Occasion:* ${occasion}`);
  }

  /* -------------------------------------------------------
    NOTES
  ------------------------------------------------------- */

  if (notes) {
    lines.push("");

    lines.push("📝 *Booking Notes*");

    lines.push(notes);
  }

  /* -------------------------------------------------------
    STAFF
  ------------------------------------------------------- */

  if (validatedStaffId) {
    if (selectedStaffName) {
      lines.push(`👤 *Requested Staff:* ${selectedStaffName}`);
    }
  }

  /* -------------------------------------------------------
    TOTAL
  ------------------------------------------------------- */

  if (total > 0) {
    lines.push("");

    lines.push(`💰 *Service Price: ₹${total.toLocaleString("en-IN")}*`);

    if (membershipDiscount > 0) {
      lines.push(`👑 *Membership Discount:* -₹${membershipDiscount.toLocaleString("en-IN")}`);
    }

    lines.push(`💰 *Payable: ₹${payable.toLocaleString("en-IN")}*`);

    if (walletApplied > 0) {
      lines.push(`💳 *Paid from wallet: ₹${walletApplied.toLocaleString("en-IN")}*`);
    }

    /* Named separately so the tenant sees a coupon bonus come off a
       booking they were never told about. */
    if (couponBonusApplied > 0) {
      lines.push(
        `🎁 *Coupon bonus applied:* -₹${couponBonusApplied.toLocaleString("en-IN")}`,
      );
    }

    const dueAtVenue = Math.max(0, payable - walletApplied);

    if (dueAtVenue > 0) {
      lines.push(`✅ *Due at venue: ₹${dueAtVenue.toLocaleString("en-IN")}*`);
    }
  }

  /* -------------------------------------------------------
    CONFIRMATION
  ------------------------------------------------------- */

  lines.push("");

  if (bookingType === "table" || bookingType === "spot") {
    lines.push("🪑 *Please confirm the reservation availability.*");
  } else if (bookingType === "appointment") {
    lines.push("💆 *Please confirm the appointment availability.*");
  } else if (bookingType === "room" || bookingType === "reservation" || isStay) {
    lines.push("🏨 *Please confirm the room availability for the selected dates.*");
  } else {
    lines.push("📅 *Please confirm the booking.*");
  }

  lines.push("");

  lines.push("✨ *Thank you!*");

  const message = lines.join("\n");

  /* -------------------------------------------------------
    WHATSAPP URL
  ------------------------------------------------------- */

  const whatsappUrl = buildWhatsAppUrl(tenant.whatsappNumber, message);

  /* -------------------------------------------------------
    RESPONSE
  ------------------------------------------------------- */

  return json({
    bookingId,

    /*
     * Keep orderId too if your frontend/common code
     * expects it.
     */
    orderId: bookingId,

    whatsappUrl,

    message,

    total,

    membershipDiscount,

    membershipApplied,

    payable,

    walletApplied,

    couponBonusApplied,

    walletBalanceAfter,

    /* Stay metadata, when this booking is a hotel/guest-house stay. */
    checkOut: checkOutDate,

    nights: stayNights,

    stay: stayDetails,

    resourceIds: validatedResourceIds,

    resourceQuantities: validatedResourceQuantities,

    /* Resource-level booking record behind the order. */
    reservationId: bookingRecord.id,

    booking: true,
  });
}