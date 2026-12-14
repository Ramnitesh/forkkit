import assert from "node:assert/strict";
import test from "node:test";
import { isSafeFolder, isStoreImage, publicIdFromUrl } from "../../../../lib/core/media-paths.mjs";

const url = (path) => `https://res.cloudinary.com/demo/image/upload/${path}`;

test("the public id is read from a delivery URL", () => {
  assert.equal(
    publicIdFromUrl(url("f_auto,q_auto/v123/indocia/production/t1/settings/logo/a%20b.webp")),
    "indocia/production/t1/settings/logo/a b",
  );
  assert.equal(publicIdFromUrl("https://example.test/a.png"), null);
  assert.equal(publicIdFromUrl("not a url"), null);
});

test("only the store's own images count as its own", () => {
  const own = url("v1/indocia/production/t1/products/p1/image/x.webp");
  assert.equal(isStoreImage(own, "t1"), true);
  assert.equal(isStoreImage(own.replace("production", "development"), "t1"), true);

  for (const other of [
    own.replace("/t1/", "/t2/"),
    url("v1/indocia/production/t10/settings/logo/x.webp"),
    url("v1/samples/t1/x.webp"),
    url("v1/indocia/production/t1.webp"),
    url("v1/indocia/production/t1/%2E%2E/t2/x.webp"),
    "https://example.test/t1.png",
  ]) {
    assert.equal(isStoreImage(other, "t1"), false, other);
  }
});

test("folder names are plain path segments", () => {
  for (const folder of ["settings", "resources", "products/3f2b-1a", "general", "upiQr"]) {
    assert.equal(isSafeFolder(folder), true, folder);
  }
  for (const folder of ["", "/x", "x/", "a//b", "../../..", "a/../b", "a b", "a?b", "x".repeat(201)]) {
    assert.equal(isSafeFolder(folder), false, folder);
  }
});
