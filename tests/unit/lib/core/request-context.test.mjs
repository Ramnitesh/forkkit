import assert from "node:assert/strict";
import test from "node:test";

import { createRequestId } from "../../../../lib/core/request-context.mjs";

test("request ID preserves a bounded caller-provided value", () => {
  const request = new Request("https://example.test/api/health", {
    headers: { "x-request-id": "caller-request-123" },
  });

  assert.equal(createRequestId(request), "caller-request-123");
});

test("request ID generates a value when absent", () => {
  const request = new Request("https://example.test/api/health");
  const requestId = createRequestId(request);

  assert.equal(typeof requestId, "string");
  assert.ok(requestId.length >= 8);
});
