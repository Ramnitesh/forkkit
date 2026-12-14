import assert from "node:assert/strict";
import { test } from "node:test";
import { qrSheetHtml } from "../../../../lib/printing/resource-qr-sheet.js";

test("names typed by the business are escaped", () => {
  const html = qrSheetHtml([{ name: "<script>x</script>", image: "data:image/png;base64,AA" }], "A & B");
  assert.ok(!html.includes("<script>x"));
  assert.ok(html.includes("A &amp; B"));
});
