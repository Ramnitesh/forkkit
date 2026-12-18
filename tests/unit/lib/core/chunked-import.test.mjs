import assert from "node:assert/strict";
import test from "node:test";

import { runInChunks } from "../../../../lib/core/chunked-import.js";

test("sends every item once, in chunks, reporting progress", async () => {
  const sent = [];
  const progress = [];

  const result = await runInChunks(
    [1, 2, 3, 4, 5],
    async (chunk) => sent.push(chunk),
    (done, total) => progress.push([done, total]),
    2,
  );

  assert.deepEqual(sent, [[1, 2], [3, 4], [5]]);
  assert.deepEqual(progress, [[0, 5], [2, 5], [4, 5], [5, 5]]);
  assert.deepEqual(result, { done: 5, error: null });
});

test("stops at the first failing chunk and says how many were saved", async () => {
  const boom = new Error("boom");
  const result = await runInChunks([1, 2, 3, 4, 5], async (_chunk, index) => {
    if (index === 1) throw boom;
  }, null, 2);

  assert.deepEqual(result, { done: 2, error: boom });
});
