import test from "node:test";
import assert from "node:assert/strict";
import {
  applyOrderOutstandingChange,
  carriesOutstanding,
  outstandingEffect,
  outstandingRowsTotal,
} from "../../../../lib/payments/customer-outstanding.js";
import { getOrderBill } from "../../../../lib/payments/order-bill.js";
import { getOrderPaymentState } from "../../../../lib/payments/order-payment-state.js";

const order = (extra = {}) => ({
  status: "pending",
  customerId: "c1",
  total: 500,
  paymentStatus: "paid",
  paymentAmount: 0,
  payments: [],
  duesCollected: 0,
  ...extra,
});

test("a bill left on account adds to the customer's outstanding", () => {
  const onAccount = order({ payments: [{ method: "outstanding", amount: 500 }] });
  assert.equal(outstandingRowsTotal(onAccount.payments), 500);
  assert.equal(outstandingEffect(onAccount), 500);
});

test("clearing earlier dues takes them off; a cancelled order moves nothing", () => {
  const paid = order({
    paymentAmount: 700,
    duesCollected: 200,
    payments: [{ method: "cash", amount: 700 }],
  });
  assert.equal(outstandingEffect(paid), -200);
  assert.equal(outstandingEffect({ ...paid, status: "cancelled" }), 0);
});

test("part cash and part outstanding: 300 cash + 400 outstanding on a 500 bill owing 200", () => {
  const mixed = order({
    paymentAmount: 300,
    duesCollected: 200,
    payments: [
      { method: "cash", amount: 300 },
      { method: "outstanding", amount: 400 },
    ],
  });
  assert.equal(outstandingEffect(mixed), 200);
  assert.ok(carriesOutstanding(mixed));
  assert.equal(carriesOutstanding(order()), false);
});

test("the order shows as paid, with the account part, and owes nothing", () => {
  const onAccount = order({ payments: [{ method: "outstanding", amount: 500 }] });
  assert.equal(getOrderBill(onAccount).amountDue, 0);
  assert.equal(getOrderBill(onAccount).onAccount, 500);
  const state = getOrderPaymentState(onAccount);
  assert.equal(state.key, "paid");
  assert.equal(state.label, "Outstanding");
  assert.match(state.detail, /500/);
});

test("part cash and part on account reads Part paid", () => {
  const state = getOrderPaymentState(
    order({
      paymentAmount: 300,
      payments: [
        { method: "cash", amount: 300 },
        { method: "outstanding", amount: 200 },
      ],
    }),
  );
  assert.equal(state.key, "paid");
  assert.equal(state.label, "Part paid");
  assert.match(state.detail, /200 outstanding/);
});

test("cash taken only for earlier dues does not make the bill part paid", () => {
  const state = getOrderPaymentState(
    order({
      paymentAmount: 200,
      duesCollected: 200,
      payments: [
        { method: "cash", amount: 200 },
        { method: "outstanding", amount: 500 },
      ],
    }),
  );
  assert.equal(state.label, "Outstanding");
});

test("cash taken for earlier dues does not count as paying this bill", () => {
  const bill = getOrderBill(
    order({
      paymentAmount: 700,
      duesCollected: 200,
      payments: [{ method: "cash", amount: 700 }],
    }),
  );
  assert.equal(bill.amountDue, 0);
  assert.equal(bill.duesCollected, 200);
});

/* A stand-in database client: one customer row, and every statement recorded. */
function fakeClient(outstanding) {
  const state = { outstanding, statements: [] };
  return {
    state,
    async query(sql, params) {
      state.statements.push(sql.trim().split(/\s+/)[0]);
      if (/SELECT "outstandingAmount"/.test(sql)) {
        return { rows: [{ outstandingAmount: state.outstanding }] };
      }
      if (/UPDATE customers/.test(sql)) state.outstanding = params[0];
      return { rows: [] };
    },
  };
}

const change = (client, before, after) =>
  applyOrderOutstandingChange(client, {
    tenantId: "t1",
    orderId: "o1",
    before,
    after,
    userId: "u1",
  });

test("charging a bill with the customer's dues clears them", async () => {
  const client = fakeClient(200);
  const before = order({ paymentStatus: "unpaid", payments: [] });
  const after = order({
    paymentAmount: 700,
    duesCollected: 200,
    payments: [{ method: "cash", amount: 700 }],
  });
  await change(client, before, after);
  assert.equal(client.state.outstanding, 0);
});

test("putting the whole bill and the dues on account leaves both owed", async () => {
  const client = fakeClient(200);
  const after = order({
    duesCollected: 200,
    payments: [{ method: "outstanding", amount: 700 }],
  });
  await change(client, order({ paymentStatus: "unpaid" }), after);
  assert.equal(client.state.outstanding, 700);
});

test("saving the same order again changes nothing", async () => {
  const client = fakeClient(400);
  const saved = order({
    paymentAmount: 300,
    duesCollected: 200,
    payments: [
      { method: "cash", amount: 300 },
      { method: "outstanding", amount: 400 },
    ],
  });
  await change(client, saved, saved);
  assert.equal(client.state.outstanding, 400);
  assert.equal(client.state.statements.includes("UPDATE"), false);
});

test("cancelling gives the dues back and removes the bill from the account", async () => {
  const client = fakeClient(400);
  const saved = order({
    paymentAmount: 300,
    duesCollected: 200,
    payments: [
      { method: "cash", amount: 300 },
      { method: "outstanding", amount: 400 },
    ],
  });
  await change(client, saved, { ...saved, status: "cancelled" });
  assert.equal(client.state.outstanding, 200);
});

test("dues cannot be cleared when the customer no longer owes them", async () => {
  const client = fakeClient(50);
  const after = order({
    paymentAmount: 700,
    duesCollected: 200,
    payments: [{ method: "cash", amount: 700 }],
  });
  await assert.rejects(
    change(client, order({ paymentStatus: "unpaid" }), after),
    (error) => error.status === 409,
  );
});
