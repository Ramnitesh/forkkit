import { toast } from "sonner";
import { normalizePhone } from "@/lib/bookings/booking-membership";
import {
  writeStoredOrderSuccess,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { openExternalUrl } from "@/lib/core/phone";
import { getTenantUrl } from "@/lib/business/navigation";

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
export async function submitBookingRequest(
  {
    serviceCombinationUnavailable,
    customerAuth,
    name,
    phone,
    address,
    validateForm,
    setPlacing,
    config,
    stayRooms,
    slug,
    selectedResourceId,
    selectedResourceIds,
    selectedResourceQuantities,
    date,
    checkOut,
    stayNights,
    guests,
    selectedResourceUnits,
    stayTimes,
    showStaffPreference,
    selectedStaffId,
    time,
    notes,
    walletApplied,
    wallet,
    useWallet,
    isCustomerLinked,
    useMembership,
    stayTotal,
    selectedService,
    submittedServicePrice,
    variantSelection,
    askForVerification,
    setNameAsked,
    clearSavedForm,
    staffList,
    setPlaced,
    router,
  },
  { authToken, customer } = {},
) {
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

        ...customerAuthHeaders(slug, token),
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
