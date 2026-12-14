import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";

import {
  phoneRequestSchema,
  parseJsonRequestData,
} from "../../../../lib/core/api-validation.mjs";

test("phone request schema accepts a phone and rejects malformed shapes", async () => {
  const schema = phoneRequestSchema({
    accessToken: z.string().min(1),
  });

  assert.equal(
    schema.safeParse({
      phone: "+919876543210",
      accessToken: "verified-token",
    }).success,
    true,
  );
  assert.equal(schema.safeParse({ phone: "", accessToken: "token" }).success, false);
  assert.equal(
    schema.safeParse({ phone: "+919876543210", accessToken: "" }).success,
    false,
  );
  assert.equal(
    schema.safeParse({ phone: "+919876543210" }).success,
    false,
  );
});

test("parseJsonRequestData rejects malformed JSON-shaped bodies", async () => {
  const request = new Request("https://example.test/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "" }),
  });

  const result = await parseJsonRequestData(request, phoneRequestSchema());

  assert.deepEqual(result, {
    ok: false,
    error: "Invalid request body",
  });
});
