import assert from "node:assert/strict";
import test from "node:test";

import {
  isCorsOriginAllowed,
  parseCorsOrigins,
} from "../../../../lib/core/cors.mjs";

test("CORS allowlist rejects wildcard and accepts exact origins", () => {
  assert.deepEqual(
    parseCorsOrigins(
      "https://indocia.in, https://www.indocia.in,https://indocia.in,*",
    ),
    ["https://indocia.in", "https://www.indocia.in"],
  );
  assert.equal(
    isCorsOriginAllowed("https://indocia.in", "https://indocia.in"),
    true,
  );
  assert.equal(
    isCorsOriginAllowed(
      "https://evil.example",
      "https://indocia.in",
    ),
    false,
  );
  assert.equal(isCorsOriginAllowed("https://indocia.in", "*"), false);
});
