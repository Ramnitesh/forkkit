import { toast } from "sonner";
import { normalizePhone, openExternalUrl } from "@/lib/core/phone";
import {
  writeStoredOrderSuccess,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { clearCartCheckout } from "@/lib/orders/cart-checkout";
import { getTenantUrl } from "@/lib/business/navigation";
import { payForOrder } from "@/lib/payments/order-payment-client";
import { inr, detectServiceType } from "./format";

export async function submitCartOrder(
  {
    placingRef,
    guest,
    onGuestOrder,
    customerAuth,
    form,
    fullDeliveryAddress,
    tenant,
    items,
    isSalon,
    nameAsked,
    mode,
    deliveryLocationRequired,
    deliveryCoords,
    deliveryEvaluation,
    belowMin,
    setPlacing,
    slug,
    deliveryPincode,
    outletId,
    useWallet,
    usePoints,
    walletApplied,
    wallet,
    useMembership,
    showStaffPreference,
    cod,
    paymentMethodRef,
    askForVerification,
    setNameAsked,
    subtotal,
    deliveryFee,
    total,
    staffList,
    clear,
    checkoutClearedRef,
    whatsappSettings,
    router,
  },
  { authToken, customer } = {},
) {
  if (placingRef.current) return;

  /*
   * The token the request carries, resolved here rather than read at each
   * use. `authToken` is how the soft-login sheet hands over a token it has
   * only just received - see `withVerifiedSession` for why that cannot go
   * through state.
   */
  const token = authToken || customerAuth?.token;

  /*
   * Who the order is for, for the same reason.
   *
   * `withVerifiedSession` cannot rely on the form having caught up: it calls
   * this in the same tick as its `setForm`, so `form.phone` is still whatever
   * was typed before the sheet opened - empty, if the customer had not
   * touched the field at all, which is the normal case. Reading it would fail
   * the validation below with "enter a valid phone number" for a customer who
   * had just proved exactly that.
   *
   * A verified identity also outranks the field by definition. This is the
   * same preference the server applies when a token is present, which is why
   * `phone_mismatch` exists at all - sending the stale form value alongside a
   * token for a different number is how that error gets triggered at all.
   */
  const linked = customer || customerAuth?.customer || null;

  const identity = {
    /* A guest is asked for neither, so nothing left in the form is sent. */
    name: guest ? "" : linked?.name || form.name,
    phone: guest ? "" : linked?.phone || form.phone,
    address: fullDeliveryAddress,
    tableNumber: form.tableNumber,
    googleMapsUrl: form.googleMapsUrl,
  };

  if (!tenant) {
    return toast.error("Please wait while the store is loading");
  }

  if (!items.length) {
    return toast.error(isSalon ? "No services selected" : "Cart is empty");
  }

  if (!guest && !identity.phone) {
    return toast.error("Phone number is required");
  }

  /*
   * PhoneInput emits E.164 (+919876543210), while older sessions and DB
   * rows still hold the legacy 10-digit Indian form. Validate through the
   * same helper the checkout API uses so either shape passes, and send the
   * canonical value to keep orders/customer records consistent.
   */
  const cleanPhone = normalizePhone(identity.phone);

  if (!guest && !cleanPhone) {
    return toast.error("Please enter a valid phone number");
  }

  /*
   * A name is required only once the server has said this order has none -
   * it keeps its own and would use that, or refuse with 400 `name_required`.
   *
   * Checking it any earlier asks a returning customer to re-type a label
   * the store already holds, and the new spelling is what their order gets
   * filed under. So the field stays hidden until `name_required` reveals
   * it, and this guard only ever runs on a second submit with the field
   * visible.
   */
  if (!guest && nameAsked && !identity.name?.trim()) {
    return toast.error("Please enter your name");
  }

  if (!isSalon && mode === "delivery" && !fullDeliveryAddress.trim()) {
    return toast.error("Delivery address is required");
  }

  if (
    !isSalon &&
    mode === "delivery" &&
    deliveryLocationRequired &&
    !deliveryCoords
  ) {
    return toast.error(
      "Pin your delivery location so we can calculate the distance and fee.",
    );
  }

  /*
   * Delivery radius / PIN-code check. The server re-evaluates the same
   * rules, so this guard is just the friendly first line of defence.
   */
  if (!isSalon && mode === "delivery" && !deliveryEvaluation.eligible) {
    return toast.error(
      deliveryEvaluation.reason ||
        "Delivery is not available for this address",
    );
  }

  if (!isSalon && mode === "dine-in" && !form.tableNumber.trim()) {
    return toast.error("Table number is required");
  }

  /*
   * A time is only required where the appointment is the product -
   * salons and spas. Everything else either has no picker or treats the
   * slot as a preference.
   */
  if (isSalon && (!form.scheduledAt || !form.scheduledAt.includes("T"))) {
    return toast.error("Appointment date and time is required");
  }

  if (form.scheduledAt && !form.scheduledAt.includes("T")) {
    return toast.error("Please select a time for your scheduled order");
  }

  if (belowMin) {
    return toast.error(`Minimum order is ${inr(tenant.minOrder)}`);
  }

  placingRef.current = true;
  setPlacing(true);

  try {
    const checkoutMode = isSalon ? "appointment" : mode;

    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...customerAuthHeaders(slug, token),
      },
      body: JSON.stringify({
        tenantSlug: slug,

        /*
         * Customer pinpoint captured by "Use current location". The server
         * recomputes the distance and fee against the store's own saved
         * coordinates, so this is only a hint about where the customer is.
         */
        ...(!isSalon && mode === "delivery"
          ? {
              deliveryLocation: deliveryCoords,
              deliveryPincode,
            }
          : {}),

        ...(outletId ? { outletId } : {}),

        ...(token && (useWallet || usePoints)
          ? {
              walletApplied: useWallet ? walletApplied : 0,
              pointsRedeemed: usePoints ? Number(wallet?.points || 0) : 0,
            }
          : {}),

        /*
         * Sent whenever a coupon bonus is held, not only when one of the
         * toggles above is on. Unticking the wallet is how a customer keeps
         * their bonus for the next order, and this is the only signal that
         * says so - without it the server applies the bonus they just
         * declined, and the total they confirmed is not the total they
         * were charged.
         */
        ...(token && Number(wallet?.couponBonus?.amount || 0) > 0
          ? { couponBonusOptOut: !useWallet }
          : {}),

        ...(token ? { applyMembership: useMembership } : {}),

        customer: {
          name: identity.name,
          phone: cleanPhone || "",
          address: isSalon ? "" : identity.address,
          tableNumber:
            !isSalon && mode === "dine-in" ? identity.tableNumber.trim() : "",
          googleMapsUrl: isSalon ? "" : identity.googleMapsUrl || "",
        },

        mode: checkoutMode,

        scheduledAt: form.scheduledAt,
        occasion: form.occasion,
        notes: form.notes,

        /* Only sent for product orders when the preference is switched on. */
        staffId: showStaffPreference ? form.staffId || undefined : undefined,

        /*
         * Only meaningful when the business offers COD; otherwise the
         * default is sent and the server stores it. The server re-checks
         * against the tenant's settings so a hand-rolled request cannot
         * pick an option the business never enabled.
         */
        paymentMethod: cod.enabled
          ? paymentMethodRef.current || form.paymentMethod
          : "whatsapp",

        cakeMessage: isSalon
          ? null
          : items.find((i) => i.cakeMessage)?.cakeMessage || null,

        items: items.map((i) => ({
          productId: i.productId,
          name: i.name,
          qty: i.qty,
          unitPrice: i.unitPrice,
          variantKey: i.variantKey,
          variantOptionIds: i.variantOptionIds,
          addonIds: i.addonIds,
          variantLabel: i.variantLabel,
          addons: i.addons,
          cakeMessage: isSalon ? null : i.cakeMessage,
          diet: isSalon ? undefined : i.diet,
          serviceType: isSalon
            ? i.serviceType || detectServiceType(i)
            : undefined,
        })),
      }),
    });

    /*
     * A failed route (or a proxy in front of it) can answer with an empty
     * body. Calling res.json() on that throws a SyntaxError before the
     * friendly error handling below ever runs, so parse defensively.
     */
    const rawBody = await res.text();

    let data = {};

    if (rawBody) {
      try {
        data = JSON.parse(rawBody);
      } catch {
        data = {};
      }
    }

    if (!res.ok) {
      /*
       * The server is asking for proof of this number before it will
       * attach the order to the account it belongs to. Not an error -
       * open the OTP step and let the retry carry the token.
       */
      if (res.status === 409 && data.code === "otp_required") {
        /*
         * A stale session: this page thought it was signed in as one number
         * and the server disagreed. Re-open the sheet for the number actually
         * typed - the same path the submit button takes when nobody is signed
         * in at all, so there is one way to prove a number here and one place
         * the retry comes from.
         */
        askForVerification(form.phone);

        return;
      }

      /*
       * The server wants a name for this order, which is the only thing
       * that reveals the field. No message about why - whether the number
       * is new or just unlinked is not something this page can say before
       * the number is proved.
       */
      if (res.status === 400 && data.code === "name_required") {
        setNameAsked(true);
        toast.error("Please enter your name");

        return;
      }

      /*
       * Signed in as one number, ordering with another. The server refuses
       * rather than attaching the order to whichever it guessed.
       *
       * Unreachable while the two fields are hidden, since a signed-in
       * customer's `form.phone` is their token's phone - kept as a plain
       * toast because a stale stored session can still outlive the
       * prefill, and an error the customer can read beats a silent no-op.
       */
      if (res.status === 409 && data.code === "phone_mismatch") {
        toast.error(
          data.error ||
            "That number is not the one you're signed in with. Unlink and try again.",
        );

        return;
      }

      throw new Error(
        data.error ||
          (res.status >= 500
            ? "The server could not create the order. Please try again."
            : "Failed to create order"),
      );
    }

    const createdOrder = {
      ...(data.order || {}),

      items:
        data.order?.items ||
        items.map((i) => ({
          productId: i.productId,
          name: i.name,
          qty: i.qty,
          unitPrice: i.unitPrice,
          variantLabel: i.variantLabel,
          addons: i.addons,
          cakeMessage: isSalon ? null : i.cakeMessage,
          serviceType: isSalon
            ? i.serviceType || detectServiceType(i)
            : undefined,
        })),

      subtotal: data.order?.subtotal ?? subtotal,

      deliveryFee: data.order?.deliveryFee ?? deliveryFee,

      total: data.order?.total ?? data.total ?? total,

      id: data.order?.id || data.orderId || data.id || null,
    };

    /* A guest cannot open the account or checkout pages: confirm right here. */
    if (guest) {
      clear();
      checkoutClearedRef.current = true;
      clearCartCheckout(slug);
      onGuestOrder({
        orderId: createdOrder.id || "",
        total: createdOrder.total,
        tableNumber: identity.tableNumber.trim(),
        upiPayment: data.upiPayment || null,
        whatsappUrl: data.whatsappUrl || null,
      });

      if (whatsappSettings.afterOrder.redirectToWhatsApp && data.whatsappUrl) {
        openExternalUrl(data.whatsappUrl);
      }

      return;
    }

    /*
     * The confirmation lives on the account page from here.
     *
     * It used to be a full-page success screen owned by this file. That
     * meant a customer who ordered as a guest had no history to return to:
     * the only record of what they bought was one screen, reachable only
     * until they left it. Every order is now attached to a verified account,
     * so the account's Orders tab carries the confirmation - and the
     * WhatsApp button - above the history it joins.
     */
    writeStoredOrderSuccess(slug, {
      kind: "order",

      orderId: data.order?.id || data.orderId || data.id || null,

      staffName: showStaffPreference
        ? staffList.find((member) => member.id === form.staffId)?.name || null
        : null,

      whatsappUrl: data.whatsappUrl || null,

      mode: checkoutMode,

      isSalon,

      total: createdOrder.total ?? total,

      itemCount: (createdOrder.items || []).reduce(
        (sum, item) => sum + Number(item.qty || 0),
        0,
      ),

      items: (createdOrder.items || []).map((item) => ({
        name: item.name,
        qty: Number(item.qty || 0),
        unitPrice: Number(item.unitPrice || 0),
        variantLabel: item.variantLabel || null,
      })),

      /*
       * The identity the order was actually placed with, not whatever the
       * form still holds - after a soft login that is the verified account's
       * number and name, not the empty field the customer never touched.
       */
      form: {
        ...form,
        ...identity,
      },
    });

    clear();

    checkoutClearedRef.current = true;
    clearCartCheckout(slug);

    toast.success(
      isSalon
        ? "Appointment created successfully!"
        : "Order created successfully!",
    );

    /*
     * Auto-opening WhatsApp is a business opt-in and is independent of the
     * payment step. A store can enable both: the chat opens in a new tab
     * while the UPI sheet (or gateway checkout) stays on this one.
     */
    if (whatsappSettings.afterOrder.redirectToWhatsApp && data.whatsappUrl) {
      openExternalUrl(data.whatsappUrl);
    }

    /*
     * When the business collects money at checkout, take the customer to the
     * order's own checkout URL straight after the order exists. If the
     * customer abandons or the payment is not confirmed, the order stays
     * "Pending payment" with a Pay Now button on the account screen - it is
     * never silently marked as paid.
     */
    let redirectedToCheckout = false;

    if (data.onlinePayment && createdOrder.id) {
      /* Store UPI wins over the gateway. */
      if (data.upiPayment?.link) {
        redirectedToCheckout = true;
        router.push(
          getTenantUrl(slug, `/account/order/${createdOrder.id}/checkout`),
        );
      } else {
        try {
          const returnUrl = `${window.location.origin}/t/${slug}/account/order/${createdOrder.id}?payment=returned`;

          const paymentResult = await payForOrder({
            slug,
            orderId: createdOrder.id,
            returnUrl,
          });

          if (!paymentResult.paid && paymentResult.error) {
            toast.error(paymentResult.error);
          }
        } catch (paymentError) {
          console.error(paymentError);
          toast.error(
            paymentError.message ||
              "Payment could not be opened. Please use Pay Now.",
          );
        }
      }
    }

    if (!redirectedToCheckout) {
      router.push(getTenantUrl(slug, "/account?tab=orders"));
    }
  } catch (error) {
    console.error(error);

    toast.error(
      error.message ||
        (isSalon ? "Failed to create appointment" : "Failed to create order"),
    );
  } finally {
    placingRef.current = false;
    setPlacing(false);
  }
}
