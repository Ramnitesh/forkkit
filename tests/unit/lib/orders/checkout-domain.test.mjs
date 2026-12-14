import assert from "node:assert/strict";
import test from "node:test";

import {
  resolveCheckoutMode,
  validateCheckoutModeDetails,
  resolveStorefrontIdentity,
} from "../../../../lib/orders/checkout-domain.mjs";

test("checkout mode prefers supported requested mode", () => {
  assert.equal(
    resolveCheckoutMode(["pickup", "delivery"], "delivery"),
    "delivery",
  );
  assert.equal(
    resolveCheckoutMode(["pickup", "delivery"], "dine-in"),
    "pickup",
  );
});

test("checkout mode falls back deterministically", () => {
  assert.equal(resolveCheckoutMode(["pickup", "delivery"], ""), "pickup");
  assert.equal(resolveCheckoutMode(["delivery"], ""), "delivery");
  assert.equal(resolveCheckoutMode([], ""), "pickup");
});

test("checkout validates dine-in table and delivery address", () => {
  assert.deepEqual(
    validateCheckoutModeDetails("dine-in", {}),
    {
      ok: false,
      error: "table number is required",
    },
  );
  assert.deepEqual(
    validateCheckoutModeDetails("delivery", { address: " " }),
    {
      ok: false,
      error: "delivery address is required",
    },
  );
  assert.deepEqual(
    validateCheckoutModeDetails("pickup", {}),
    { ok: true, mode: "pickup" },
  );
});

test("storefront identity requires OTP for an existing unverified phone", () => {
  assert.deepEqual(
    resolveStorefrontIdentity({
      jwtCustomerId: null,
      submittedPhone: "+919876543210",
      accountRow: { name: "Existing Customer" },
    }),
    {
      ok: false,
      code: "otp_required",
      error: "Please verify the OTP sent to this number to continue",
    },
  );
});

test("storefront identity rejects signed-in phone mismatch", () => {
  assert.deepEqual(
    resolveStorefrontIdentity({
      jwtCustomerId: "customer-1",
      jwtPhone: "+919876543210",
      submittedPhone: "+919876543211",
      typedName: "Customer",
    }),
    {
      ok: false,
      code: "phone_mismatch",
      error: "phone mismatch",
    },
  );
});

test("storefront identity resolves account and JWT name fallbacks", () => {
  assert.deepEqual(
    resolveStorefrontIdentity({
      jwtCustomerId: "customer-1",
      jwtPhone: "+919876543210",
      submittedPhone: "+919876543210",
      accountRow: { name: "Account Name" },
      typedName: "",
    }),
    { ok: true, resolvedName: "Account Name" },
  );

  assert.deepEqual(
    resolveStorefrontIdentity({
      jwtCustomerId: "customer-1",
      jwtPhone: "+919876543210",
      submittedPhone: "+919876543210",
      jwtName: "JWT Name",
    }),
    { ok: true, resolvedName: "JWT Name" },
  );
});

test("a dine-in guest needs no OTP or name and goes by the table", () => {
  const accountRow = { id: "c1", name: "Real Owner" };
  const base = { submittedPhone: "", accountRow, guest: true };

  assert.deepEqual(resolveStorefrontIdentity({ ...base, tableNumber: "4" }), {
    ok: true,
    resolvedName: "Table 4",
  });
  assert.equal(resolveStorefrontIdentity({ ...base, tableNumber: "Table 7" }).resolvedName, "Table 7");
});
