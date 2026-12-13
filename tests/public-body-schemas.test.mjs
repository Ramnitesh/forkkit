import assert from "node:assert/strict";
import test from "node:test";

import { publicBodies } from "../lib/public-body-schemas.mjs";

/* What the screens send, read back the way a route receives it. */
const sent = (body) => JSON.parse(JSON.stringify(body));
const accepts = (name, body) => {
  const result = publicBodies[name].safeParse(sent(body));
  assert.ok(result.success, `${name} refused: ${result.error?.message}`);
};
const refuses = (name, body) =>
  assert.equal(publicBodies[name].safeParse(body).success, false, `${name} accepted ${JSON.stringify(body)?.slice(0, 80)}`);

/* The shape buildProductSelection() returns (lib/product-options.js). */
const selection = {
  variantKey: "v1:o2",
  variantOptionIds: { v1: "o2" },
  variantLabel: "Full",
  addonIds: ["a1"],
  addons: [{ id: "a1", name: "Candle", price: 20 }],
};

const cartLine = {
  productId: "p1",
  name: "Chocolate cake",
  qty: 2,
  unitPrice: 720,
  variantKey: selection.variantKey,
  variantOptionIds: selection.variantOptionIds,
  addonIds: selection.addonIds,
  variantLabel: selection.variantLabel,
  addons: selection.addons,
  cakeMessage: null,
  diet: "veg",
};

test("checkout accepts what the cart sends", () => {
  accepts("checkout", {
    tenantSlug: "shop",
    deliveryLocation: { lat: 12.9, lng: 77.5 },
    deliveryPincode: "560001",
    outletId: "o1",
    walletApplied: 100,
    pointsRedeemed: 0,
    couponBonusOptOut: false,
    applyMembership: true,
    customer: { name: "Asha", phone: "+919876543210", address: "12 Road", tableNumber: "", googleMapsUrl: "" },
    mode: "delivery",
    scheduledAt: "",
    occasion: "",
    notes: "",
    staffId: undefined,
    paymentMethod: "whatsapp",
    cakeMessage: null,
    items: [cartLine, { productId: "p2", name: "Tea", qty: 1, unitPrice: 20 }],
  });
});

test("booking accepts what the booking page sends, for a slot and for a stay", () => {
  const common = {
    tenantSlug: "shop",
    customer: { name: "Asha", phone: "+919876543210", address: "" },
    bookingType: "appointment",
    scheduledAt: "2026-12-20T10:00:00",
    notes: "",
    occasion: "",
    walletApplied: 50,
    couponBonusOptOut: true,
    applyMembership: false,
  };

  accepts("booking", {
    ...common,
    service: { id: "p1", name: "Haircut", price: 300, duration: 45, variantKey: null, variantOptionIds: {}, addonIds: [], variantLabel: null, addons: [] },
  });
  accepts("booking", {
    ...common,
    resourceId: "r1",
    resourceIds: ["r1", "r2"],
    resourceQuantities: { r1: 1, r2: 2 },
    checkOut: "2026-12-22",
    guests: 3,
    staffId: "s1",
    stay: { checkIn: "2026-12-20", checkOut: "2026-12-22", nights: 2, guests: 3, rooms: 3, resourceIds: ["r1", "r2"], resourceQuantities: { r1: 1, r2: 2 }, resourceNames: ["Deluxe", "Suite"], checkInTime: "12:00", checkOutTime: "11:00" },
    service: { id: "r1", name: "Deluxe, Suite", price: 9000, duration: null, variantLabel: "2 nights · 3 rooms", addons: [] },
  });
  accepts("booking", { ...common, service: null, guests: undefined });
});

test("sign-up, sign-in and the other public forms are accepted as sent", () => {
  const accessToken = "header.payload.signature";
  accepts("phoneSignup", {
    accessToken,
    template: "restaurant",
    industry: null,
    setup: {},
    businessName: "Shop",
    slug: "shop",
    tagline: "",
    ownerName: "Asha",
    whatsappNumber: "+919876543210",
    phone: "+919876543210",
    address: "12 Road",
    location: { latitude: 12.9, longitude: 77.5, address: "12 Road" },
    visitorId: "visitor-1",
    attribution: { referrer: "", utmSource: "", utmMedium: "", utmCampaign: "" },
  });
  for (const name of ["businessLogin", "partnerLogin"]) {
    accepts(name, { phone: "+919876543210", accessToken });
    accepts(name, { phone: "+919876543210", pin: "1234" });
    accepts(name, { phone: "+919876543210", accessToken, pin: "1234", setupPin: true });
  }
  accepts("partnerRegister", { name: "Asha", phone: "+919876543210", email: null, accessToken });
  accepts("loginOtpRequest", { phone: "9876543210", requireUserExists: false, allowExistingUser: false, forPartner: true });
  accepts("loginOtpVerify", { phone: "9876543210", code: "123456" });
  accepts("customerOtpRequest", { phone: "9876543210", tenantSlug: "shop" });
  accepts("customerOtpVerify", { phone: "9876543210", code: "123456", tenantSlug: "shop", couponCode: "ASHA-10" });
  accepts("couponCheck", { tenantSlug: "shop", code: "ASHA-10" });
  accepts("membership", { planId: "plan-1", idempotencyKey: "key-1" });
  accepts("membership", { action: "contribute", membershipId: "m1", amount: "250" });
  accepts("orderPayment", { action: "start", orderId: "order-1", returnUrl: "https://shop.test/account" });
});

test("missing fields are left for the route to report, and unknown ones pass", () => {
  for (const schema of Object.values(publicBodies)) {
    assert.ok(schema.safeParse({}).success);
    assert.ok(schema.safeParse({ somethingNew: { any: true } }).success);
  }
});

test("wrong types and oversized values are refused", () => {
  for (const name of Object.keys(publicBodies)) {
    refuses(name, null);
    refuses(name, "text");
    refuses(name, []);
  }
  refuses("checkout", { customer: { name: { first: "A" } } });
  refuses("checkout", { customer: "Asha" });
  refuses("checkout", { items: "p1" });
  refuses("checkout", { items: [{ qty: {} }] });
  accepts("checkout", { items: [{ qty: "two" }] });
  refuses("checkout", { items: Array.from({ length: 201 }, () => ({})) });
  refuses("checkout", { walletApplied: {} });
  refuses("checkout", { applyMembership: "yes" });
  refuses("checkout", { notes: "x".repeat(2001) });
  refuses("booking", { tenantSlug: ["shop"] });
  refuses("booking", { resourceIds: [{}] });
  refuses("phoneSignup", { ownerName: 7 });
  refuses("phoneSignup", { businessName: "x".repeat(201) });
  refuses("businessLogin", { phone: "1".repeat(33) });
  refuses("partnerLogin", { accessToken: "x".repeat(4097) });
  refuses("loginOtpVerify", { code: 123456 });
});
