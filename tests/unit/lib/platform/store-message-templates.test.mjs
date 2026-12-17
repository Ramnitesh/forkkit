import test from "node:test";
import assert from "node:assert/strict";
import { CLOSING, MESSAGE_TEMPLATES, toTitleCase, buildTemplateValues, fillTemplate, pickOwner } from "../../../../lib/platform/store-message-templates.js";

test("pickOwner prefers the owner role, else the first user", () => {
  assert.equal(pickOwner([{ role: "staff", name: "A" }, { role: "owner", name: "B" }]).name, "B");
  assert.equal(pickOwner([{ role: "staff", name: "A" }]).name, "A");
  assert.equal(pickOwner([]), null);
});

test("fillTemplate fills known placeholders and keeps unknown ones", () => {
  const values = buildTemplateValues({ tenant: { name: "Sunrise", slug: "sunrise" }, users: [{ role: "owner", name: "Asha" }], storeUrl: "https://sunrise.indocia.in" });
  assert.equal(fillTemplate("Hi {ownerName}, {storeName} {storeUrl} {nope}", values), "Hi Asha, Sunrise https://sunrise.indocia.in {nope}");
});

test("names are title-cased and every template closes with the site", () => {
  assert.equal(toTitleCase("sunrise CAFE"), "Sunrise Cafe");
  assert.equal(buildTemplateValues({ tenant: { name: "sunrise cafe" }, users: [{ role: "owner", name: "asha PATEL" }] }).ownerName, "Asha Patel");
  assert.ok(MESSAGE_TEMPLATES.every((t) => t.body.endsWith(CLOSING)) && CLOSING.includes("www.indocia.in"));
});
