import { customerSessionToken } from "@/lib/auth/session-cookies.mjs";
import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/core/mongodb";
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { resolveTeamSettings } from "@/lib/business/team-settings";
import {
  createBooking,
  normalizeResourceSelections,
} from "@/lib/bookings/bookings";
import { resolveStayTimes } from "@/lib/business/business-hours";
import {
  formatStaySummary,
  normalizeStayDetails,
} from "@/lib/bookings/stay-details";

import { json, err, jsonValue, refuseBody } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { verifyToken } from "@/lib/auth/auth";
import { ensureCustomerRecord, findCustomerByPhone } from "@/lib/business/customers";
import { priceBookingService } from "@/lib/storefront/storefront-pricing";
import { buildWhatsAppUrl, normalizePhone } from "@/lib/core/phone";
import {
  applyMembershipDiscount,
} from "@/lib/growth/membership";
import {
  getTenantEnabledModules,
  tenantHasWallet,
  getCustomerWalletBalance,
} from "@/lib/growth/wallet";
import { getHeldRedeemerBonus } from "@/lib/growth/coupons";
import { buildBookingMessage } from "@/lib/bookings/booking-message";
import { announceBooking } from "@/lib/bookings/booking-records";
import {
  findBookingResources,
  checkBookingAvailability,
  recheckBookingAvailability,
} from "@/lib/bookings/booking-availability";
import { chargeAndRecord } from "@/lib/storefront/storefront-charge";
import { resolveStorefrontIdentity } from "@/lib/orders/checkout-domain.mjs";
import { readPublicBody } from "@/api/_lib/public-limit";
import { publicBodies } from "@/lib/core/public-body-schemas.mjs";
import { storeInstant } from "@/lib/core/store-time.mjs";

/** POST /api/booking - reservations / appointments with WhatsApp notification. */
export async function POST(request) {
  const db = getDb();

  const { body, refused } = await readPublicBody(request, "booking", { scopeByStore: true });
  if (refused) return refused;
  const invalid = refuseBody(publicBodies.booking, body);
  if (invalid) return invalid;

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

  /* The service is priced from the catalog, never from the request. */
  if (service) {
    const isRoom = Boolean(checkOutDate) && requestedResourceIds.includes(String(service.id));
    const pricing = await priceBookingService(db, tenant.id, { ...service, qty: 1 }, { isRoom });
    if (!pricing.ok) return err(pricing.error, pricing.status, pricing.code);
    service = pricing.service;
  }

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
     Grandfathering mirrors lib/auth/record-access: a tenant that already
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

  const scheduledDate = new Date(storeInstant(scheduledAt));

  if (Number.isNaN(scheduledDate.getTime())) {
    return err("invalid scheduledAt", 400);
  }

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

  const found = await findBookingResources(db, tenant.id, requestedSelections, requestedResourceIds);
  if (!found.ok) return err(found.error, found.status);
  const { selectedResources, validatedResourceIds, validatedResourceId, validatedResourceQuantities } = found;

  const wanted = {
    tenant,
    scheduledDate,
    scheduledAt,
    isStay,
    checkOutDate,
    selectedResources,
    validatedResourceIds,
  };
  const availability = await checkBookingAvailability(db, wanted);
  if (!availability.ok) return err(availability.error, availability.status);
  const { stayNights } = availability;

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

  const { token, refused: crossSite } = customerSessionToken(request);
  if (crossSite) return err("forbidden", 403);

  if (token) {
    const payload = verifyToken(token);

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

  const identity = resolveStorefrontIdentity({
    jwtCustomerId,
    jwtPhone,
    submittedPhone: customerPhone,
    accountRow: bookingAccount,
    typedName,
    jwtName,
  });

  if (!identity.ok) {
    if (identity.code === "phone_mismatch") {
      return err(
        "You are signed in with a different number. Use your own number, or sign out to book with another one.",
        409,
        "phone_mismatch",
      );
    }
    return err(identity.error, identity.code === "otp_required" ? 409 : 400, identity.code);
  }

  const resolvedName = identity.resolvedName;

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
   * lib/orders/order-items.js).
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
    amount from their wallet balance. The debit is made in the
    same transaction that saves the booking. Cancellations refund the wallet via
    the business orders route (reverseMembershipUsage + refund).
  ------------------------------------------------------- */

  let walletApplied = 0;

  let couponBonusApplied = 0;

  let couponId = null;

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

      /* Recorded with the debit, so the next booking cannot quietly take the
         customer's own topped-up cash while calling it the reward. */
      if (heldBonus && couponBonusApplied > 0) couponId = heldBonus.couponId;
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

  const saveBooking = (client) => createBooking(client, {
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

  const insertOrder = (client, bookingRecord) => client.query(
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

  let bookingRecord;

  const saved = await chargeAndRecord(
    db,
    {
      tenantId: tenant.id,
      customerId: jwtCustomerId,
      orderId: bookingId,
      reason: "Booking payment",
      wallet: walletApplied,
      couponId,
      couponAmount: couponBonusApplied,
    },
    async (client) => {
      bookingRecord = await saveBooking(client);

      if (!bookingRecord) {
        throw new Error("Booking record could not be created");
      }

      await insertOrder(client, bookingRecord);
    },
    (client) => recheckBookingAvailability(client, wanted),
  );

  if (!saved.ok) return err(saved.error, saved.status);

  const { walletBalanceAfter } = saved;

  /*
   * Membership usage is NOT recorded here - the discounted amount is
   * consumed from the member's balance only when the booking is marked
   * completed (see business/orders/[id] PATCH), then shown in the
   * payment details ("Paid via membership amount").
   */

  const { selectedResourceName, selectedStaffName } = await announceBooking(db, {
    tenant,
    bookingId,
    bookingType,
    scheduledAt,
    isStay,
    checkOutDate,
    stayNights,
    stayDetails,
    bookingCustomerId,
    bookingRecord,
    bookingItems,
    normalizedCustomer,
    selectedResources,
    validatedResourceId,
    validatedResourceIds,
    validatedResourceQuantities,
    validatedStaffId,
    notes,
    occasion,
    total,
    payable,
    walletApplied,
  });

  const message = buildBookingMessage({
    bookingId,
    tenant,
    bookingType,
    scheduledAt,
    isStay,
    checkOutDate,
    stayNights,
    stayDetails,
    stayTimes,
    validatedResourceIds,
    selectedResourceName,
    normalizedCustomer,
    service,
    serviceVariant,
    serviceAddons,
    servicePrice,
    occasion,
    notes,
    validatedStaffId,
    selectedStaffName,
    total,
    membershipDiscount,
    payable,
    walletApplied,
    couponBonusApplied,
  });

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