import assert from "node:assert/strict";
import test from "node:test";
import { buildCheckoutMessage } from "../../../../lib/orders/checkout-message.js";

test("the order message lists the items, the charges and what is left to pay", () => {
  const { message, amountDue } = buildCheckoutMessage({
    tenant: { name: "Corner Bakery", template: "retail" },
    orderId: "abcdef12-0000",
    mode: "delivery",
    customer: {},
    customerDetails: { address: "1 Road" },
    deliveryEvaluation: { pin: "560001" },
    paymentMethodValue: "cod",
    onlinePayment: false,
    items: [{ name: "Bun", qty: 2, unitPrice: 100, addons: [{ name: "Jam" }] }],
    subtotal: 200,
    deliveryFee: 40,
    membershipDiscount: 0,
    pointsDiscount: 20,
    walletApplied: 100,
    couponBonusApplied: 0,
    total: 240,
  });

  assert.equal(amountDue, 120);
  for (const line of [
    "🎉 *New Order #ABCDEF12*",
    "👋 *Hi Corner Bakery!*",
    "📮 PIN: 560001",
    "💵 *Payment:* Cash on delivery",
    "🔹 *2 × Bun*",
    "   ➕ Jam",
    "🧾 Subtotal: ₹200",
    "💳 Paid from wallet: ₹100",
    "✅ *Payable: ₹120*",
  ]) {
    assert.ok(message.split("\n").includes(line), line);
  }
});
