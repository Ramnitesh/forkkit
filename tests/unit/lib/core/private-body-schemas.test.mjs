import assert from "node:assert/strict";
import test from "node:test";

import { privateBodies } from "../../../../lib/core/private-body-schemas.mjs";

/* What the screens send, read back the way a route receives it. */
const sent = (body) => JSON.parse(JSON.stringify(body));
const accepts = (name, body) => {
  const result = privateBodies[name].safeParse(sent(body));
  assert.ok(result.success, `${name} refused: ${result.error?.message}`);
};
const refuses = (name, body) =>
  assert.equal(privateBodies[name].safeParse(body).success, false, `${name} accepted ${JSON.stringify(body)?.slice(0, 80)}`);

test("money requests from the register and the dashboard are accepted", () => {
  const item = { productId: "p1", catalogId: "p1", name: "Tea", qty: 2, unitPrice: 20, variantOptionIds: { v: "o" }, addonIds: ["a"], addons: [{ name: "x", price: 1 }] };
  const bill = {
    items: [item],
    mode: "dine-in",
    customer: { name: "Walk-in", phone: null, address: null },
    scheduledAt: null,
    notes: null,
    customerId: null,
    manualDiscount: 0,
    taxRate: 5,
    applyMembership: false,
    businessDate: "2026-12-13",
    outletId: null,
    paymentSource: "external",
    resourceId: null,
    resourceIds: [],
    resourceQuantities: {},
    assignedStaffId: null,
  };
  accepts("businessOrder", { ...bill, tokenize: true, status: "pending" });
  accepts("businessOrder", { walletDraw: 120, walletPot: "membership" });
  accepts("businessOrder", { payments: [{ method: "cash", amount: 20 }], paidItems: [{ key: "k", amount: 20 }], paymentStatus: "paid" });
  accepts("orderQuote", bill);
  accepts("walletAdjust", { customerId: "c1", walletDelta: -50, reason: "fix" });
  accepts("walletSettings", { pointsRate: "1", pointValue: "0.5", redeemEnabled: true, minOrderToEarn: 200, minRedeemPoints: 50, maxRedeemPercent: 50 });
  accepts("couponProgram", { isActive: true, sharerRewardAmount: 50, redeemerRewardAmount: 50, minOrderValue: 0, attributionWindowDays: 30, qualifiesOn: "completed", requirePaid: false });
  accepts("membershipAdmin", { action: "create-plan", name: "Gold", price: "999", durationDays: "365", benefits: "one\ntwo", applicableProductIds: [], isActive: true });
});

test("saving the store's catalog and settings is accepted, however long the lists", () => {
  accepts("product", {
    name: "Cake",
    description: "x".repeat(10000),
    price: 100,
    discountPrice: null,
    images: ["https://cdn.test/a.jpg"],
    badges: ["New"],
    variantCombinations: Array.from({ length: 3000 }, (_, i) => ({ key: String(i), price: 1 })),
    stockQty: null,
    available: true,
  });
  accepts("resource", { name: "Room", amenities: "AC, TV", images: [], capacity: "2", price: "", orderIndex: 1, isActive: true });
  accepts("tenant", {
    name: "Shop",
    slug: "shop",
    template: "restaurant",
    industry: null,
    whatsappNumber: "+919876543210",
    socialLinks: {},
    deliveryFee: "20",
    minOrder: 0,
    businessHours: { monday: { open: "09:00", close: "21:00" } },
    location: null,
    paymentSettings: { cod: { enabled: true } },
  });
  accepts("seoSettings", { slug: "shop", name: "Shop", seoTitle: "Shop", seoDesc: "Cakes", googleVerification: "<meta name=\"google-site-verification\" content=\"abc123def456\" />" });
  accepts("markRead", { ids: Array.from({ length: 1000 }, (_, i) => "n" + i) });
  accepts("teamMember", { name: "Sam", phone: "+919876543210", role: "staff", permissions: ["orders:read"] });
  accepts("inventory", { adjust: { type: "add", qty: "5", note: "" } });
});

test("values a route explains itself are left to the route", () => {
  accepts("product", { price: "abc", discountPrice: "abc", stockQty: "x" });
  accepts("walletAdjust", { walletDelta: "abc" });
  accepts("platformAction", { action: "x", isActive: "yes", platformPermissions: "all" });
});

test("missing fields are left for the route to report, and unknown ones pass", () => {
  for (const schema of Object.values(privateBodies)) {
    assert.ok(schema.safeParse({}).success);
    assert.ok(schema.safeParse({ somethingNew: { any: true } }).success);
  }
});

test("wrong types and oversized values are refused", () => {
  for (const name of Object.keys(privateBodies)) {
    refuses(name, null);
    refuses(name, "text");
    refuses(name, []);
  }
  refuses("businessOrder", { items: Array.from({ length: 201 }, () => ({})) });
  refuses("businessOrder", { customerId: { id: 1 } });
  refuses("walletAdjust", { walletDelta: {} });
  refuses("product", { name: ["Cake"] });
  refuses("product", { description: "x".repeat(20001) });
  refuses("resource", { isActive: "yes" });
  refuses("markRead", { ids: "n1" });
});
