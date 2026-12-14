import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FEATURE_HIGHLIGHTS,
  getBusinessHighlights,
} from "../../../../components/common/feature-highlights.js";

const labels = (tenant) => getBusinessHighlights(tenant).map((item) => item.label);

test("a salon sees appointments and services, not stock or orders", () => {
  const shown = labels({ template: "salon" });
  assert.ok(shown.includes("Appointments"));
  assert.ok(shown.includes("Services"));
  assert.ok(!shown.includes("Inventory"));
  assert.ok(!shown.includes("Orders"));
});

test("industry slugs with hyphens are recognised", () => {
  assert.ok(labels({ industry: "gift-shop" }).includes("Returns"));
  assert.ok(labels({ industry: "guest-house" }).includes("Room Bookings"));
});

test("an unknown business sees the general list", () => {
  assert.equal(getBusinessHighlights({ template: "other" }), FEATURE_HIGHLIGHTS);
  assert.equal(getBusinessHighlights(null), FEATURE_HIGHLIGHTS);
});
