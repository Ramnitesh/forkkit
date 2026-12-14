import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  captureResourceLink,
  markResourceLinkUsed,
  readResourceLink,
  resourceLinkPath,
} from "../../../../lib/storefront/resource-link.js";

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
};

beforeEach(() => {
  globalThis.sessionStorage = memory();
  globalThis.localStorage = memory();
});

test("an ordering business lands on the menu, others on booking", () => {
  const table = { id: "r1", type: "table" };
  assert.equal(resourceLinkPath(table, true), "?resource=r1");
  assert.equal(resourceLinkPath(table, false), "/booking?resource=r1");
  assert.equal(resourceLinkPath({ id: "p", type: "parking", outletId: "o2" }, true), "/booking?resource=p&outlet=o2");
});

test("a scanned link is remembered with its outlet", () => {
  captureResourceLink("cafe", "?resource=r1&outlet=o2");
  assert.equal(readResourceLink("cafe").id, "r1");
  assert.equal(localStorage.getItem("indocia-outlet-cafe"), "o2");

  markResourceLinkUsed("cafe", "cart");
  assert.equal(readResourceLink("cafe").cart, true);

  captureResourceLink("cafe", "?resource=r2");
  assert.equal(readResourceLink("cafe").cart, undefined);
});

test("a visit without a link changes nothing", () => {
  captureResourceLink("cafe", "?ref=ABC");
  assert.equal(readResourceLink("cafe"), null);
});
