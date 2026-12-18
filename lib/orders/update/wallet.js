/*
 * A staff-initiated wallet draw or return. It moves money in its own
 * transaction (lib/orders/order-wallet.js), then records what that did on the draft.
 */
import { moveOrderWallet } from "@/lib/orders/order-wallet";
import { normalizePaymentSource } from "@/lib/payments/payment-source";
import { getMembershipAllowance } from "@/lib/growth/membership";

export async function applyWalletPayment({ db, user, body, orderId, beforeSnapshot, membership, membershipDrawRequested, recomputedTotal, draft }) {
  const { setParts, values, events, paymentChanged_fields } = draft;

  /* -------------------------------------------------------
     WALLET PAYMENT (staff-initiated)

     Settles part or all of the bill from the customer's stored
     money at the counter. Kept out of `setParts` on purpose: it
     moves money and is committed in its own transaction by
     moveOrderWallet, not folded into the record UPDATE.

     `walletPot` names which balance is drawn: "membership" spends
     the member's allowance now, "wallet" (the default) spends their
     general balance. Both were previously reachable only one at a
     time - membership credit exclusively at completion - so the pot
     is explicit here rather than inferred from paymentSource.

     Refused alongside a status change. The settle and unwind paths
     both read walletApplied off the up-front snapshot, so a draw and
     a completion/cancellation in one request would either settle
     membership credit against a stale figure or refund less than was
     taken. Two requests, both correct.
  ------------------------------------------------------- */

  let walletResult = null;

  if (body.walletDraw !== undefined || body.walletReturn !== undefined) {
    if (body.walletDraw !== undefined && body.walletReturn !== undefined) {
      return { error: "Take from wallet and return to wallet cannot be combined", status: 400 };
    }

    const isReturn = body.walletReturn !== undefined;

    const pot =
      String(body.walletPot || "wallet")
        .trim()
        .toLowerCase() === "membership"
        ? "membership"
        : "wallet";

    /*
     * The run's unspent credit, so a general-wallet draw leaves room for
     * the draw that happens at completion instead of competing with it.
     * Zero for a non-member, which makes the cap the plain outstanding
     * balance as before.
     *
     * Not read for a membership draw: that pot caps itself against the
     * same figure inside the draw's own transaction, where reading it here
     * would be a pool read racing the spend it is meant to bound.
     */
    const membershipAllowance =
      pot === "membership" || !beforeSnapshot.membershipId
        ? 0
        : await getMembershipAllowance(beforeSnapshot.membershipId);

    if (
      body.status !== undefined &&
      String(body.status || "")
        .trim()
        .toLowerCase() !== String(beforeSnapshot.status || "").toLowerCase()
    ) {
      return { error: "Change the status separately from taking wallet payment", status: 400 };
    }

    if (String(beforeSnapshot.status || "").toLowerCase() === "cancelled") {
      return { error: "A cancelled record cannot take wallet payment", status: 400 };
    }

    /*
     * WHICH POT THE RECORD IS SETTLED FROM, as the draw sees it.
     *
     * `beforeSnapshot.paymentSource` is not the answer when the request says
     * otherwise. It is the PRE-update snapshot, so it is always one step behind
     * an explicit `paymentSource` already pushed into the SET clause above -
     * and that one step is a deadlock rather than a cosmetic lag.
     *
     * The general-wallet cap in moveOrderWallet reserves
     * `drawsMembershipAtCompletion(source) ? min(total, allowance) : 0`. So on a
     * record whose saved method is membership, a general draw reserves the
     * whole bill and caps itself to zero, while an explicit
     * `paymentSource: "wallet"` sits unread in the same request. The owner is
     * told to switch to the wallet; they did; the switch is in the body; and
     * the draw is still refused. Nothing in the request can clear a
     * reservation the request is not allowed to see the end of.
     *
     * Reachable after a hard reset in particular: the reset zeroes the money
     * but leaves `paymentSource` alone (there is no "undecided" member in
     * PAYMENT_SOURCES, and "membership" is the default), so the record
     * re-opens with a live reservation over a bill it no longer owes.
     *
     * So the draw is told the source this request is about to persist. The
     * explicit-source auto-record further down already intends exactly this -
     * it just sits behind a refusal it could never get past.
     *
     * A MEMBERSHIP draw is the exception and is pinned to "membership". It is
     * drawing the very pot that reservation protects, so it must always see
     * itself as the settling source - a membership draw carrying
     * `paymentSource: "wallet"` would release its own reservation and then
     * overdraw the outstanding bill.
     *
     * `total` moves for a general draw too, and for the same class of reason.
     * Settling from the general wallet means the membership discount is
     * withdrawn, so this request re-prices the bill upward - but a draw that
     * capped against the DISCOUNTED total would take ₹47 of a ₹79 bill, write
     * `walletApplied` 47, and leave ₹32 owing on a record the owner was told
     * they had just settled. The cap has to be the same figure the order
     * UPDATE below is about to write, or the money and the record disagree.
     *
     * Null until the block above has run, which is why it falls back to the
     * snapshot: a plain draw that touches neither items nor consent still
     * prices itself against the stored total, exactly as before.
     */
    const walletOrderState = {
      ...beforeSnapshot,
      paymentSource: membershipDrawRequested
        ? "membership"
        : body.paymentSource !== undefined
          ? normalizePaymentSource(body.paymentSource)
          : normalizePaymentSource(beforeSnapshot.paymentSource),
      total:
        typeof recomputedTotal === "number"
          ? recomputedTotal
          : Number(beforeSnapshot.total || 0),
      membershipAllowance,
      ...(membershipDrawRequested
        ? {
            membershipId: membership?.membershipId || null,
            membershipPlanId: membership?.membershipPlanId || null,
            membershipDiscount: Number(membership?.membershipDiscount || 0),
            membershipEligibleAmount: Number(membership?.membershipEligibleAmount || 0),
            membershipApplied: membership?.membershipApplied === true,
          }
        : {}),
    };

    walletResult = await moveOrderWallet({
      db,
      orderId,
      tenantId: user.tenantId,
      customerId: beforeSnapshot.customerId,
      userId: user.userId,
      before: walletOrderState,
      type: isReturn ? "credit" : "debit",
      amount: isReturn ? body.walletReturn : body.walletDraw,
      pot,
      allowOverdraft: pot === "membership" && body.membershipOverdraw === true,
    });

    if (!walletResult.ok) {
      return { error: walletResult.error, status: walletResult.status || 400 };
    }

    /*
     * A draw is a statement of fact about how the record was paid, so it
     * records the pot it came from.
     *
     * Without this the record keeps whatever `paymentSource` it had, and a
     * bill settled entirely from membership credit still reads as cash - which
     * is not a cosmetic mismatch. `drawsMembershipAtCompletion` keys off the
     * stored source, and the client's own reservation figure ("₹X of this
     * bill is still reserved for membership credit") is derived from it, so a
     * stale value makes the screen argue with the money.
     *
     * Only when the body did not say otherwise: an explicit `paymentSource`
     * was already pushed above, and pushing it twice would put two
     * assignments to the same column in one SET clause.
     */
    if (
      !isReturn &&
      body.paymentSource === undefined &&
      walletResult.pot &&
      walletResult.pot !== normalizePaymentSource(beforeSnapshot.paymentSource)
    ) {
      setParts.push(`"paymentSource"=$${draft.index++}`);
      values.push(walletResult.pot);

      paymentChanged_fields.push("source");
    }

    events.push({
      eventType: "payment_changed",
      summary: isReturn
        ? `Returned to wallet ₹${walletResult.moved.toLocaleString("en-IN")}`
        : walletResult.pot === "membership"
          ? `Paid from membership wallet ₹${walletResult.moved.toLocaleString("en-IN")}`
          : `Paid from wallet ₹${walletResult.moved.toLocaleString("en-IN")}`,
      detail: {
        wallet: isReturn ? "returned" : "drawn",
        pot: walletResult.pot,
        requested: Number(isReturn ? body.walletReturn : body.walletDraw),
        moved: walletResult.moved,
        clamped: walletResult.clamped,
        walletApplied: walletResult.walletApplied,
        balanceAfter: walletResult.balanceAfter,
      },
    });

    /*
     * AUTO PAID STATUS.
     *
     * Staff pressing "pay from wallet" or "pay from membership wallet" has
     * answered the only question paymentStatus exists to answer, so the
     * record is not left reading unpaid while its own figures say the bill
     * is covered - and, just as importantly, is not left reading paid after
     * a partial draw.
     *
     * Derived from the record's post-draw state rather than from what was
     * requested, because the server may have moved less than asked: the
     * draw is capped at the outstanding bill and at the pot's balance.
     *
     * `walletApplied` is the running total the bill reduces against, and
     * `total` is already net of the membership discount, so the two are
     * directly comparable. A credit can never settle a bill - only a
     * return makes the record underpaid again, which is handled by the
     * same derivation on that request.
     */
    const settledTotal = Math.max(0, Number(beforeSnapshot.total || 0));

    const settledApplied = Math.max(
      0,
      Number(walletResult.walletApplied ?? beforeSnapshot.walletApplied ?? 0),
    );

    const settledDue = Math.max(0, settledTotal - settledApplied);

    const settledStatus = settledDue <= 0 ? "paid" : "unpaid";

    /*
     * paymentAmount is deliberately left alone. It is the external rail's
     * figure - the typed-in Cash/UPI/Card amount on the record - and a
     * draw against a stored balance is not money that changed hands at the
     * counter, so folding it in here would make the two rails
     * indistinguishable on the bill.
     */
    if (settledStatus !== String(beforeSnapshot.paymentStatus || "unpaid")) {
      setParts.push(`"paymentStatus"=$${draft.index++}`);
      values.push(settledStatus);

      events.push({
        eventType: "payment_changed",
        summary: `Payment marked ${settledStatus}`,
        detail: {
          before: beforeSnapshot.paymentStatus || "unpaid",
          after: settledStatus,
          outstanding: settledDue,
          derived: true,
        },
      });
    }
  }

  return { walletResult };
}
