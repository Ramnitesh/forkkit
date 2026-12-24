import assert from "node:assert/strict";
import test from "node:test";
import "../../../integration/resolve-aliases.mjs";

const { normalizeTaxSettings, sellerSnapshot, validateTaxSettings } = await import("../../../../lib/orders/gst/tax-settings.js");
const { currentDesign, sellerWithDesign } = await import("../../../../lib/orders/invoice-design.js");

test("design and payment fields are cleaned up", () => {
  const s = normalizeTaxSettings({
    paymentTermsDays: "15",
    accentColor: "#1D4ED8",
    showUpiQr: true,
    defaultPrintFormat: "a4",
    bank: { accountName: " Acme ", accountNumber: "1234 5678-90", ifsc: "hdfc0001234", bankName: "HDFC" },
  });

  assert.equal(s.paymentTermsDays, 15);
  assert.equal(s.accentColor, "#1d4ed8");
  assert.equal(s.showUpiQr, true);
  assert.equal(s.defaultPrintFormat, "a4");
  assert.deepEqual(s.bank, { accountName: "Acme", accountNumber: "1234567890", ifsc: "HDFC0001234", bankName: "HDFC", branch: "" });
});

test("bad values fall back to the defaults", () => {
  const s = normalizeTaxSettings({ paymentTermsDays: 999, accentColor: "red", defaultPrintFormat: "fax", showUpiQr: "yes" });

  assert.equal(s.paymentTermsDays, null);
  assert.equal(s.accentColor, "");
  assert.equal(s.defaultPrintFormat, "auto");
  assert.equal(s.showUpiQr, false);
  assert.equal(normalizeTaxSettings(null).paymentTermsDays, null);
  assert.equal(normalizeTaxSettings({ paymentTermsDays: 0 }).paymentTermsDays, 0);
});

test("a malformed IFSC is rejected on save", () => {
  assert.ok(validateTaxSettings(normalizeTaxSettings({ bank: { ifsc: "BADCODE" } })).ifsc);
  assert.deepEqual(validateTaxSettings(normalizeTaxSettings({ bank: { ifsc: "HDFC0001234" } })), {});
});

test("the snapshot keeps the look, but the current settings win when it is shown", () => {
  const old = normalizeTaxSettings({ legalName: "Acme", accentColor: "#111111", bank: { accountNumber: "111" } });
  const snap = sellerSnapshot({ name: "Acme" }, old);

  assert.equal(snap.accentColor, "#111111");

  const now = sellerWithDesign(snap, { accentColor: "#0f766e", bank: { accountNumber: "222" }, showUpiQr: true }, { upi: { enabled: true, id: "acme@okbank", name: "Acme" } });

  assert.equal(now.accentColor, "#0f766e");
  assert.equal(now.bank.accountNumber, "222");
  assert.equal(now.upiId, "acme@okbank");
  assert.equal(now.showUpiQr, true);
  assert.equal(now.name, "Acme");
  assert.equal(currentDesign(null, null).upiId, "");
});
