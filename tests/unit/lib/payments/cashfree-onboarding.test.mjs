import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

import { deriveOnboardingState, merchantIdFor } from "../../../../lib/payments/cashfree-onboarding/state.js";
import { onboardingSignatureValid } from "../../../../lib/payments/cashfree-onboarding/webhook-signature.js";

test("state follows Cashfree's status and PG KYC", () => {
  assert.equal(deriveOnboardingState({ onboarding_status: "Created" }), "pending");
  assert.equal(deriveOnboardingState({ onboarding_status: "ACTIVE" }), "active");
  assert.equal(
    deriveOnboardingState({ product_status: [{ product_name: "PG", product_min_kyc_status: "MIN_KYC_SUBMITTED" }] }),
    "submitted",
  );
  assert.equal(
    deriveOnboardingState({ product_status: [{ product_name: "PG", product_min_kyc_status: "MIN_KYC_APPROVED" }] }),
    "active",
  );
  assert.equal(deriveOnboardingState({ onboarding_status: "REJECTED" }), "rejected");
  assert.equal(deriveOnboardingState({ onboarding_status: "SUSPENDED" }), "suspended");
});

test("merchant id is safe and within 40 characters", () => {
  const id = merchantIdFor("a".repeat(60));

  assert.ok(id.length <= 40);
  assert.match(merchantIdFor("t_1!@#"), /^[a-zA-Z0-9_-]+$/);
});

test("webhook signature accepts Cashfree's formula and rejects others", () => {
  const sign = (msg) => createHmac("sha256", "key").update(msg).digest("base64");

  assert.equal(onboardingSignatureValid("key", "123", "{}", sign("123.{}")), true);
  assert.equal(onboardingSignatureValid("key", "123", "{}", sign("123{}")), true);
  assert.equal(onboardingSignatureValid("key", "123", "{}", sign("124.{}")), false);
  assert.equal(onboardingSignatureValid("", "123", "{}", sign("123.{}")), false);
  assert.equal(onboardingSignatureValid("key", "123", "{}", ""), false);
});
