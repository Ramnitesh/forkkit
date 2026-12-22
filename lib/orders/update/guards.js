/*
 * What an edit is allowed to touch: resets, settled records, the membership
 * toggle, staff assignment and the outlet. Refusals come back as { error, status }.
 */
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { validateOutletForWrite } from "@/lib/business/outlets";
import {
  DEFAULT_ORDER_STATUS,
  canEditRecord,
  isTerminalStatus,
  normalizeOrderStatus,
} from "@/lib/orders/order-status";
import { orderBalanceDue } from "@/lib/payments/order-payments";

/**
 * Body fields that describe WHAT was sold, FOR whom, WHEN and BY whom.
 *
 * Refused once a record is `completed` or `cancelled` - see SETTLED RECORDS
 * ARE READ-ONLY in the PATCH handler. Listed by name so a new editable field
 * has to be added here deliberately rather than inheriting editability from
 * the fact that nobody thought about it.
 *
 * `status` is absent because leaving a terminal status is checked separately
 * (it requires an explicit reset). `walletReturn`, `walletDraw` and
 * `applyMembership` are absent for reasons spelled out at that check.
 */
const SETTLED_RECORD_FIELDS = [
  "items",
  "customer",
  "scheduledAt",
  "assignedStaffId",
  "resourceId",
  "resourceIds",
  "resourceQuantities",
  "outletId",
  "paymentType",
  "paymentAmount",
  "paymentSource",
  "manualDiscount",
  "taxRate",
  "payments",
  "trackingNote",
];

/**
 * The subset of a record that may still be written after it has completed,
 * but ONLY while it still carries an unpaid balance.
 *
 * Completion is not the same thing as settlement. An order can reach
 * `completed` before the counter has collected the money for it (the
 * register and the orders screen both allow this on purpose), and the
 * invoice it issued then remains payable - exactly like a bill handed to a
 * customer. Locking the payment fields at completion left those records
 * unpayable: the register showed "already settled" and the server refused
 * the write, even though nothing had been collected.
 *
 * These fields record money against the bill; they do not re-price it, so
 * allowing them cannot change what was sold or what the invoice says. A
 * record that has already collected its total stays fully locked, and a
 * cancelled record never takes payment.
 */
const PAYMENT_COLLECTION_FIELDS = [
  "paymentType",
  "paymentAmount",
  "paymentSource",
  "payments",
];

export async function checkReset({ body, beforeSnapshot, user }) {
  /* -------------------------------------------------------
     SETTLED RECORDS ARE READ-ONLY, AND A RESET IS THE ONLY WAY BACK

     Reaching `completed` or `cancelled` is not a label change: it has
     issued an invoice, deducted stock, awarded loyalty points, grown
     lifetime spend and moved money out of one or both of the customer's
     wallets. Re-pricing or re-scheduling the record afterwards would leave
     all of that describing a bill that no longer exists - and did so,
     because nothing here used to check.

     The server is the authority: a UI that is merely
     out of date must not be able to rewrite a settled record.

     `hardReset` is the deliberate exception, and it is deliberately
     separate from "set the status to pending". Before this, dragging the
     status dropdown away from `completed` unwound the wallet, the
     membership run, the points and the coupon bonus as a silent
     side effect of an ordinary save - with no permission check, no
     confirmation and one generic `status_changed` row as the audit
     trail. That is the opposite of a reset.
  ------------------------------------------------------- */

  const explicitReset = body.hardReset === true;

  /*
   * Dragging a settled record back to an open status (completed → pending,
   * cancelled → confirmed, ...) is a re-open, whichever way the client asks
   * for it. Instead of refusing the request and making the owner press a
   * separate reset button, it is promoted here to a full reset: the money
   * machinery below unwinds and the audit trail says what actually
   * happened. Role-gated just below.
   *
   * Moving between the two terminal states (completed ⇄ cancelled) is
   * deliberately NOT a reset - an ordinary, audited status change, with
   * the transition machinery below handling invoice, stock and refunds
   * per move.
   */
  const implicitTarget = normalizeOrderStatus(body.status);

  const implicitReset =
    !explicitReset &&
    implicitTarget !== null &&
    !isTerminalStatus(implicitTarget) &&
    isTerminalStatus(beforeSnapshot);

  const hardResetRequested = explicitReset || implicitReset;

  if (hardResetRequested) {
    /*
     * Three things are worth resetting, and they are not the same thing:
     *
     *   a settled record   completed or cancelled - it has issued an
     *                     invoice, deducted stock, moved money.
     *   a paid record      money is out of a wallet but the completion
     *                     save never landed, so it is still `pending`.
     *   a covered bill     the member's discount settled it in full. No
     *                     money moved and no invoice exists - but the
     *                     record is fixed all the same.
     *
     * The second is the commoner mistake, and it used to have no way out at
     * all: a wallet draw commits the moment it is pressed, so "paid but not
     * yet completed" is a state the record sits in whenever the owner draws
     * the full amount and then decides the order was wrong. Refusing a reset
     * there would leave the money gone with no button that gives it back.
     *
     * The third is covered below, with its own reasoning.
     */
    const hasMoneyOut = Number(beforeSnapshot.walletApplied || 0) > 0;

    /*
     * The third case, and the one this guard was missing.
     *
     * A bill that owes nothing at all - a member's discount covered it in
     * full - is fixed on the edit screen: the items lock and the status
     * completes itself, both because "no more can be added once payment is
     * made" plainly covers a bill that was never owed anything. But nothing
     * had moved, so neither of the two conditions below was true and the
     * reset was refused.
     *
     * Which mattered only because the status dropdown is locked there too.
     * A record that cannot be edited, cannot be re-statused and cannot be
     * reset is not locked, it is stranded: the owner would have to cancel
     * the whole thing in the database. So the reset is allowed here, and it
     * has no work to do - `resetUnwindsMoney` is false, so no refund, no
     * invoice, no stock, no points. It amounts to a confirmed and audited
     * status change, which is precisely what should be required to undo an
     * automatic one.
     *
     * Mirrors `billSettled` in the client: items present, and nothing owing.
     */
    const settledBill =
      Array.isArray(beforeSnapshot.items) &&
      beforeSnapshot.items.length > 0 &&
      Math.max(
        0,
        Number(beforeSnapshot.total || 0) -
          Number(beforeSnapshot.walletApplied || 0),
      ) <= 0;

    if (!isTerminalStatus(beforeSnapshot) && !hasMoneyOut && !settledBill) {
      return { error: "This record is neither settled nor holding any payment, so there's nothing to reset", status: 400 };
    }

    /*
     * Same role set as staff assignment (see STAFF below). A reset hands
     * real money back and re-opens an issued invoice, which is at least as
     * consequential as moving who served the customer - and it is the one
     * action in this route with no natural undo, so it is gated the same
     * way rather than left open to whoever can edit orders.
     */
    if (!["owner", "manager", "super_admin"].includes(user.role)) {
      return { error: implicitReset
          ? "Only the owner or a manager can re-open a settled record"
          : "Only the owner or a manager can reset a settled record", status: 403 };
    }

    if (
      explicitReset &&
      normalizeOrderStatus(body.status) !== DEFAULT_ORDER_STATUS
    ) {
      return { error: "A reset can only put a record back to pending", status: 400 };
    }
  }

  return { hardResetRequested };
}

export async function checkSettledEdit({ body, beforeSnapshot, hardResetRequested }) {
  if (!hardResetRequested && !canEditRecord(beforeSnapshot)) {
    const normalizedStoredStatus = String(
      beforeSnapshot.status || "",
    ).toLowerCase();

    /*
     * A completed record that still owes money is closed, not settled.
     *
     * The invoice issued at completion is payable, and money collected
     * afterwards (cash / UPI / card at the counter) is a normal receipt
     * against it. Only the fields that RECORD that money are reachable;
     * everything that describes what was sold stays locked.
     *
     * Cancelled records take no payment at all, and a completed record
     * that has already collected its total is genuinely settled - both
     * fall through to the old read-only answer.
     */
    const collectingBalance =
      normalizedStoredStatus === "completed" &&
      orderBalanceDue(beforeSnapshot) > 0.01;

    const settledEdits = SETTLED_RECORD_FIELDS.filter(
      (field) =>
        body[field] !== undefined &&
        !(collectingBalance && PAYMENT_COLLECTION_FIELDS.includes(field)),
    );

    if (settledEdits.length > 0) {
      return { error: `A ${beforeSnapshot.status} record can't be edited. Reset it first if something needs to change.`, status: 409 };
    }

    /*
     * `paymentStatus` is not in SETTLED_RECORD_FIELDS (an open record has
     * always been able to correct it), so guard the one thing it could do
     * here: mark a record paid without collecting anything on it.
     */
    const paymentStatusChanging =
      body.paymentStatus !== undefined &&
      String(body.paymentStatus || "unpaid")
        .trim()
        .toLowerCase() !==
        String(beforeSnapshot.paymentStatus || "unpaid").toLowerCase();

    if (!collectingBalance && paymentStatusChanging) {
      return { error: `A ${beforeSnapshot.status} record can't be edited. Reset it first if something needs to change.`, status: 409 };
    }

    if (body.walletDraw !== undefined) {
      return { error: "A settled record can't take wallet payment", status: 409 };
    }
  }

  return {};
}

export async function checkMembershipConsent({ body, beforeSnapshot, effectiveCustomerId, user }) {
  /* -------------------------------------------------------
     MEMBERSHIP CONSENT (edit-screen toggle)

     The owner can apply or withdraw the member's discount on
     a record that is still open. Guarded up front so the UI
     can't be out of sync with what the server will accept:
     a completed or cancelled record has had its credit spent
     and an invoice issued, an unlinked record has no member,
     and a store with the module off offers no memberships.
  ------------------------------------------------------- */

  const consentProvided = body.applyMembership !== undefined;

  /*
   * Only a consent that actually MOVES counts as a change.
   *
   * The edit screen always forwards its toggle with the save, so an
   * untouched `false` is not a request to withdraw a discount. Treating
   * it as one made every save of an unlinked record fail with a
   * membership error the owner never asked for - including plain status
   * and payment updates.
   */
  const consentChanged =
    consentProvided &&
    (beforeSnapshot.membershipApplied === true) !==
      (body.applyMembership === true);

  if (consentChanged) {
    /*
     * The status this save PRODUCES, not the one it inherited - otherwise
     * a single request could apply a discount and complete the bill in
     * one go, slipping past the "settled bills are locked" rule this
     * guard exists to enforce.
     */
    const nextStatus = String(
      body.status ?? beforeSnapshot.status ?? "",
    ).toLowerCase();

    if (nextStatus === "completed" || nextStatus === "cancelled") {
      return { error: "Membership discount can't be changed on a completed or cancelled record", status: 400 };
    }

    /*
     * `effectiveCustomerId`, not the stored one: this is the id the save
     * is about to persist, so linking a member and applying their
     * discount together is accepted.
     */
    if (!effectiveCustomerId) {
      return { error: "Link a customer to this record before using a membership", status: 400 };
    }

    const modules = await getTenantEnabledModules(user.tenantId);

    if (!modules.includes("membership")) {
      return { error: "Memberships are not enabled for this store", status: 400 };
    }
  }

  return { consentProvided, consentChanged };
}

/*
 * Run before the wallet step: a draw commits money on its own, so nothing that
 * can still refuse the edit may come after it.
 */
export async function checkStaffAndOutlet({ user, body }) {
  /*
   * Anyone who may edit the bill may hand it to someone else. The route has
   * already refused a staff member who is not the bill's assigned staff.
   */
  if (
    body.assignedStaffId !== undefined &&
    !["owner", "manager", "super_admin", "staff"].includes(user.role)
  ) {
    return { error: "You cannot assign staff", status: 403 };
  }

  if (body.outletId === undefined) return {};

  const outletCheck = await validateOutletForWrite(user.tenantId, body.outletId);

  return outletCheck.ok ? { outletCheck } : { error: outletCheck.error, status: 400 };
}
