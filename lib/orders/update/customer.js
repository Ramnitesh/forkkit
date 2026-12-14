/*
 * The customer on an edited record: who it is linked to and what is stored.
 */
import { ensureCustomerRecord } from "@/lib/business/customers";

export async function resolveEffectiveCustomer({ user, body, beforeSnapshot }) {
  /* -------------------------------------------------------
     EFFECTIVE CUSTOMER (resolved before anything reads it)

     The membership needs a *linked* member, and the link is derived
     from the phone on the record. Resolving it here - before the
     preview, the consent guards and the recompute - is what lets the
     owner link a member and apply their discount in the SAME save.

     Reading the pre-edit `customerId` instead rejected exactly that
     flow ("Link a customer to this record before using a membership")
     while the edit screen happily offered the toggle, because the
     linking that the same request performs happens further down.

     Also backfills records that already carry a phone but a NULL
     `customerId` (walk-ins, legacy rows). Their phone never
     "changes", so the relink below used to leave them unlinkable
     forever - and the membership permanently unreachable.
  ------------------------------------------------------- */

  const incomingPhone = String(body.customer?.phone ?? "").trim();
  const storedPhone = String(beforeSnapshot.customer?.phone ?? "").trim();
  const requestedPhone = incomingPhone || storedPhone;

  /*
   * A CHANGED phone is a re-link, and it has to be resolved up here for the
   * same reason the unlinked case is.
   *
   * The guard used to read `!effectiveCustomerId` alone, so the lookup only
   * ever ran for a record carrying no customer at all. Switching a record from
   * a non-member to a member therefore priced the membership against the
   * customer the record was LEAVING: both the preview and the save answered
   * `membershipDiscount: 0`, and the screen said exactly that - "the discount
   * on this bill comes out at zero" - on a bill that did carry one. The
   * relink further down did still happen, but only after the discount had
   * already been decided, so a save put the member on the record and left the
   * benefit unpriced.
   *
   * `ensureCustomerRecord` is find-or-create by phone, so this stays
   * idempotent and cannot duplicate a directory entry.
   */
  const customerRelinking =
    Boolean(incomingPhone) && incomingPhone !== storedPhone;

  let effectiveCustomerId = beforeSnapshot.customerId || null;
  let newlyLinkedCustomerId = null;

  if (requestedPhone && (!effectiveCustomerId || customerRelinking)) {
    newlyLinkedCustomerId = await ensureCustomerRecord({
      tenantId: user.tenantId,
      phone: requestedPhone,
      name: body.customer?.name || beforeSnapshot.customer?.name || null,
      source: "walkin",
    });

    effectiveCustomerId = newlyLinkedCustomerId || effectiveCustomerId;
  }

  return { effectiveCustomerId, newlyLinkedCustomerId };
}

export async function applyCustomer({ db, user, body, orderId, beforeSnapshot, resourcePricing, newlyLinkedCustomerId, draft }) {
  const { setParts, values, events } = draft;

  /* -------------------------------------------------------
     CUSTOMER (name & mobile number)
  ------------------------------------------------------- */

  if (body.customer !== undefined) {
    const { rows: currentCustomer } = await db.query(
      `
        SELECT customer
        FROM orders
        WHERE id=$1 AND "tenantId"=$2
        LIMIT 1
      `,
      [orderId, user.tenantId],
    );

    if (!currentCustomer[0]) {
      return { error: "Order not found", status: 404 };
    }

    const existing = currentCustomer[0].customer || {};
    const raw = body.customer || {};

    const gets = (key, fallback) => {
      const value = raw[key];

      return value === undefined ? fallback : value;
    };

    const customer = {
      name: String(gets("name", existing.name || "") || "").trim(),
      phone: String(gets("phone", existing.phone || "") || "").trim(),
      address: gets("address", existing.address || "") || "",
      tableNumber: gets("tableNumber", existing.tableNumber || "") || "",
      googleMapsUrl: gets("googleMapsUrl", existing.googleMapsUrl || "") || "",
      guests:
        gets("guests", existing.guests) === null ||
        gets("guests", existing.guests) === undefined
          ? (existing.guests ?? null)
          : Number(gets("guests", existing.guests)),
      /*
       * Keep the shared stay snapshot when a generic edit touches the
       * customer block, and mirror the per-resource counts written to the
       * booking layer on this save.
       */
      ...(existing.stay ? { stay: existing.stay } : {}),
      resourceQuantities:
        resourcePricing.resourceQuantities !== null
          ? resourcePricing.resourceQuantities
          : existing.resourceQuantities || {},
    };

    /*
     * A linked record must keep a name or a phone.
     *
     * This used to be unconditional, and unconditional was right: the edit
     * screen let you type both, so an empty block meant the owner had cleared
     * a customer by accident. Refusing it was the guard against quietly
     * detaching somebody from a bill.
     *
     * That reasoning died with the editable fields. Name and phone are read
     * from the directory now - there is no way to clear them from the order -
     * so an empty identity can only mean the record never had a customer. And
     * on such a record the block is legitimate: a booking with a typed-in
     * location and no customer is a real thing, and rejecting it would strand
     * the address the owner just entered with no field left to type a name
     * into.
     *
     * So the guard is now tied to what it was protecting: the link. A record
     * with a `customerId` cannot be saved with its customer blanked out.
     */
    if (beforeSnapshot.customerId && !customer.name && !customer.phone) {
      return { error: "Customer name or phone is required", status: 400 };
    }

    setParts.push(`"customer"=$${draft.index++}::jsonb`);
    values.push(JSON.stringify(customer));

    /*
     * Re-link the customer account when the phone changes so the
     * activity history stays attached to the right directory entry.
     *
     * A record that carries a phone but no `customerId` is linked too:
     * its phone never "changes", so the change-only condition left
     * walk-ins and legacy rows permanently unlinkable - and the
     * membership permanently unreachable. `newlyLinkedCustomerId` is
     * the same lookup already done above, so no duplicate call.
     */
    if (customer.phone) {
      const needsLink =
        customer.phone !== (existing.phone || "") || !beforeSnapshot.customerId;

      if (needsLink) {
        const linkedId =
          newlyLinkedCustomerId ||
          (await ensureCustomerRecord({
            tenantId: user.tenantId,
            phone: customer.phone,
            name: customer.name,
            source: "walkin",
          }));

        if (linkedId && linkedId !== beforeSnapshot.customerId) {
          setParts.push(`"customerId"=$${draft.index++}`);
          values.push(linkedId);
        }
      }
    }

    const customerChanged =
      customer.name !== (beforeSnapshot.customer?.name || "") ||
      customer.phone !== (beforeSnapshot.customer?.phone || "");

    if (customerChanged) {
      events.push({
        eventType: "customer_changed",
        summary: `Customer updated to ${customer.name}${customer.phone ? ` (${customer.phone})` : ""}`,
        detail: {
          before: beforeSnapshot.customer?.name || null,
          after: customer.name,
        },
      });
    }
  }

  return {};
}
