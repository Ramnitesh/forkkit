import test from "node:test";
import assert from "node:assert/strict";

import {
  formatNotificationDetails,
  notificationTitle,
} from "../../../../lib/messaging/notification-message.js";

const items = (count) =>
  Array.from({ length: count }, (_, i) => ({ qty: 1, name: `Item ${i + 1}` }));

test("counts every item the body leaves out", () => {
  const seven = formatNotificationDetails({ items: items(7), itemsCount: 7 });
  const ten = formatNotificationDetails({ items: items(8), itemsCount: 10 });

  assert.ok(seven.includes("+2 more items"));
  assert.ok(ten.includes("+5 more items"));
});

test("adds no remainder line when every item is listed", () => {
  const lines = formatNotificationDetails({ items: items(5), itemsCount: 5 });

  assert.equal(lines.some((line) => line.startsWith("+")), false);
});

test("titles name the order or booking", () => {
  assert.equal(
    notificationTitle({ type: "order", orderId: "1a2b3c4d-5e6f" }),
    "New order #1A2B3C4D",
  );
  assert.equal(
    notificationTitle({ type: "payment", meta: { orderRef: "42" } }),
    "Payment received #42",
  );
  assert.equal(
    notificationTitle({ type: "booking", meta: { bookingRef: "AB12" } }),
    "New booking #AB12",
  );
});

test("a cancelled booking is not called an order", () => {
  assert.equal(
    notificationTitle({
      type: "cancellation",
      meta: { recordType: "booking", orderRef: "AB12" },
    }),
    "Booking cancelled #AB12",
  );
});

test("other notifications keep their stored title", () => {
  assert.equal(
    notificationTitle({ type: "test", title: "Test alert" }),
    "Test alert",
  );
});

test("a push for an assignment says it is assigned to you", () => {
  assert.equal(
    notificationTitle({ type: "order", orderId: "5bf76efe-1", meta: { assignedTo: "ravi", orderRef: "5BF76EFE" } }),
    "Order #5BF76EFE assigned to you",
  );
});

test("an ordinary order push still reads as a new order", () => {
  assert.equal(
    notificationTitle({ type: "order", orderId: "5bf76efe-1", meta: { orderRef: "5BF76EFE" } }),
    "New order #5BF76EFE",
  );
});
