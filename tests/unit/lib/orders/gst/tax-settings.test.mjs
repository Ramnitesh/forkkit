import test from "node:test";
import assert from "node:assert/strict";

import { normalizeTaxSettings, validateTaxSettings } from "../../../../../lib/orders/gst/tax-settings.js";
import { withCheckChar } from "../../../../../lib/orders/gst/gstin.js";

test("blank input is an unregistered profile that validates", () => {
  const s = normalizeTaxSettings(null);

  assert.equal(s.gstRegistered, false);
  assert.deepEqual(validateTaxSettings(s), {});
});

test("GSTIN fills state and PAN; bad GSTIN is reported", () => {
  const gstin = withCheckChar("27AAPFU0939F1Z");
  const ok = normalizeTaxSettings({ gstRegistered: true, gstin: ` ${gstin.toLowerCase()} `, legalName: "Acme" });

  assert.equal(ok.stateCode, "27");
  assert.equal(ok.pan, "AAPFU0939F");
  assert.deepEqual(validateTaxSettings(ok), {});

  const bad = normalizeTaxSettings({ gstRegistered: true, gstin: "27AAPFU0939F1Z0", legalName: "Acme" });

  assert.equal(validateTaxSettings(bad).gstin, "This GSTIN is not valid");
});

test("junk is clamped", () => {
  const s = normalizeTaxSettings({ defaultGstRate: 500, defaultDocType: "credit_note", invoicePrefix: "ab-1!", licences: [{ label: "FSSAI", number: "" }] });

  assert.equal(s.defaultGstRate, 100);
  assert.equal(s.defaultDocType, "tax_invoice");
  assert.equal(s.invoicePrefix, "AB1");
  assert.equal(s.licences.length, 0);
});
