import assert from "node:assert/strict";
import test from "node:test";

import { publicLegalInfo, withPublicLegalInfo } from "../../../../lib/storefront/public-legal.js";

const base = {
  gstRegistered: true,
  gstin: "27AAPFU0939F1ZV",
  legalName: "Acme Foods",
  registeredAddress: "1 Main Rd",
  licences: [{ label: "FSSAI", number: "123" }],
  bank: { accountNumber: "999" },
};

test("hidden unless the business turns it on", () => {
  assert.equal(publicLegalInfo(base), null);
  assert.equal(publicLegalInfo({ ...base, showOnStorefront: false }), null);
});

test("shows only the public fields when on", () => {
  const info = publicLegalInfo({ ...base, showOnStorefront: true });

  assert.equal(info.gstin, base.gstin);
  assert.deepEqual(info.licences, base.licences);
  assert.equal("bank" in info, false);
});

test("GSTIN hidden when not GST registered", () => {
  assert.equal(publicLegalInfo({ ...base, gstRegistered: false, showOnStorefront: true }).gstin, "");
});

test("tenant row loses taxSettings", () => {
  const tenant = withPublicLegalInfo({ id: 1, taxSettings: { ...base, showOnStorefront: true } });

  assert.equal("taxSettings" in tenant, false);
  assert.equal(tenant.legalInfo.legalName, "Acme Foods");
});
