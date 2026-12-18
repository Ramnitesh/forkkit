import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canPayOnline,
  isCashfreeActive,
  normalizePaymentSettings,
} from "../../../../lib/payments/payment-settings.js";

const tenant = (online) => ({ paymentSettings: { online } });
const order = { total: 500, status: "pending", paymentStatus: "unpaid" };

test("Cashfree is active only when enabled and connected", () => {
  assert.equal(isCashfreeActive(tenant({ enabled: true, connected: true })), true);
  assert.equal(isCashfreeActive(tenant({ enabled: true, connected: false })), false);
  assert.equal(isCashfreeActive(tenant({ enabled: false, connected: true })), false);
  assert.equal(isCashfreeActive({}), false);
});

test("the connected flag survives normalizing", () => {
  assert.equal(normalizePaymentSettings({ online: { connected: true } }).online.connected, true);
  assert.equal(normalizePaymentSettings({}).online.connected, false);
});

test("Pay Now through Cashfree needs an active connection and an amount due", () => {
  assert.equal(canPayOnline(tenant({ enabled: true, connected: true }), order), true);
  assert.equal(canPayOnline(tenant({ enabled: true, connected: false }), order), false);
});
