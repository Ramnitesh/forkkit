import test from "node:test";
import assert from "node:assert/strict";
import { resolveSettingsSection } from "../../../../lib/business/settings-sections.mjs";

test("an owner opens the section named in the link", () => {
  assert.equal(resolveSettingsSection("hours", true), "hours");
  assert.equal(resolveSettingsSection("profile", true), "profile");
});

test("an old Store link opens the storefront section", () => {
  assert.equal(resolveSettingsSection("store", true), "look");
});

test("no section, or an unknown one, leaves the choice open", () => {
  assert.equal(resolveSettingsSection(null, true), "");
  assert.equal(resolveSettingsSection("nope", true), "");
});

test("other roles only get their profile", () => {
  assert.equal(resolveSettingsSection("payments", false), "profile");
  assert.equal(resolveSettingsSection(null, false), "profile");
});
