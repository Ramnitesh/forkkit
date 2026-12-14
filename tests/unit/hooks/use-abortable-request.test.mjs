import assert from "node:assert/strict";
import test from "node:test";

import { isAbortError } from "../../../hooks/use-abortable-request.js";

test("abort detection recognizes DOM and Node-style abort errors", () => {
  assert.equal(isAbortError({ name: "AbortError" }), true);
  assert.equal(isAbortError({ code: "ABORT_ERR" }), true);
  assert.equal(
    isAbortError({ message: "The operation was aborted" }),
    true,
  );
  assert.equal(isAbortError(new Error("Network failure")), false);
});
