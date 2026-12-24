import assert from "node:assert/strict";
import test from "node:test";
import "../../../integration/resolve-aliases.mjs";

const { dueDateFor, daysLate, invoicePaymentStates, istDay } = await import("../../../../lib/orders/invoice-payment.js");

const invoice = (over = {}) => ({
  id: "i1",
  customerId: "c1",
  status: "issued",
  docType: "tax_invoice",
  issuedAt: "2026-12-01T05:00:00.000Z",
  dueDate: null,
  total: 1000,
  ...over,
});

const paidOrder = (over = {}) => ({ total: 1000, paymentStatus: "paid", paymentSource: "external", paymentAmount: 1000, payments: [{ method: "cash", amount: 1000 }], ...over });

const states = (rows, owed = {}, today = "2026-12-20") =>
  invoicePaymentStates(rows, new Map(Object.entries(owed)), today);

test("due date is the issue day plus the terms, or none", () => {
  assert.equal(dueDateFor({ paymentTermsDays: 15 }, "2026-12-01T05:00:00.000Z"), "2026-12-16");
  assert.equal(dueDateFor({ paymentTermsDays: 0 }, "2026-12-01T05:00:00.000Z"), "2026-12-01");
  assert.equal(dueDateFor({ paymentTermsDays: null }, "2026-12-01T05:00:00.000Z"), null);
  assert.equal(dueDateFor({}, "2026-12-01T05:00:00.000Z"), null);
});

test("the issue day is the Indian calendar day", () => {
  assert.equal(istDay("2026-12-01T20:00:00.000Z"), "2026-12-02");
  assert.equal(dueDateFor({ paymentTermsDays: 1 }, "2026-12-01T20:00:00.000Z"), "2026-12-03");
});

test("daysLate counts whole days past the due date", () => {
  assert.equal(daysLate("2026-12-10", "2026-12-20"), 10);
  assert.equal(daysLate("2026-12-20", "2026-12-20"), 0);
  assert.equal(daysLate(null, "2026-12-20"), 0);
});

test("a fully collected bill is paid", () => {
  const result = states([{ invoice: invoice(), order: paidOrder() }]).get("i1");

  assert.equal(result.status, "paid");
  assert.equal(result.due, 0);
  assert.equal(result.paid, 1000);
});

test("an unpaid bill is unpaid and shows overdue only past its due date", () => {
  const order = { total: 1000, paymentStatus: "unpaid", payments: [] };
  const row = { invoice: invoice({ dueDate: "2026-12-10" }), order };

  const late = states([row]).get("i1");

  assert.equal(late.status, "unpaid");
  assert.equal(late.due, 1000);
  assert.equal(late.overdue, true);
  assert.equal(late.daysOverdue, 10);

  assert.equal(states([row], {}, "2026-12-10").get("i1").overdue, false);
  assert.equal(states([{ invoice: invoice(), order }]).get("i1").overdue, false);
});

test("a bill left on the customer's account is on account until they pay", () => {
  const order = paidOrder({ payments: [{ method: "cash", amount: 400 }, { method: "outstanding", amount: 600 }], paymentAmount: 400 });
  const row = { invoice: invoice(), order };

  const owing = states([row], { c1: 600 }).get("i1");

  assert.equal(owing.status, "on_account");
  assert.equal(owing.due, 600);
  assert.equal(owing.paid, 400);

  assert.equal(states([row], { c1: 0 }).get("i1").status, "paid");
});

test("what a customer still owes sits on their newest on-account bills first", () => {
  const onAccount = (amount) => paidOrder({ total: amount, paymentAmount: 0, payments: [{ method: "outstanding", amount }] });
  const rows = [
    { invoice: invoice({ id: "old", issuedAt: "2026-11-01T05:00:00.000Z", total: 500 }), order: onAccount(500) },
    { invoice: invoice({ id: "mid", issuedAt: "2026-11-15T05:00:00.000Z", total: 500 }), order: onAccount(500) },
    { invoice: invoice({ id: "new", issuedAt: "2026-12-01T05:00:00.000Z", total: 500 }), order: onAccount(500) },
  ];

  const result = states(rows, { c1: 700 });

  assert.equal(result.get("new").due, 500);
  assert.equal(result.get("mid").due, 200);
  assert.equal(result.get("old").due, 0);
  assert.equal(result.get("old").status, "paid");
});

test("credit notes and cancelled documents carry no payment state", () => {
  const order = paidOrder();

  assert.equal(states([{ invoice: invoice({ docType: "credit_note" }), order }]).get("i1").status, "none");
  assert.equal(states([{ invoice: invoice({ status: "cancelled" }), order }]).get("i1").status, "none");
});
