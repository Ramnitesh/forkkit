/* A push must reach open pages, so they can reload instead of polling. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

async function push({ visibility, payload }) {
  const handlers = {};
  const messages = [];
  const shown = [];
  const self = {
    addEventListener: (name, handler) => {
      handlers[name] = handler;
    },
    clients: {
      matchAll: async () => [
        { visibilityState: visibility, postMessage: (message) => messages.push({ ...message }) },
      ],
    },
    registration: { showNotification: async (title) => shown.push(title) },
  };
  vm.runInNewContext(readFileSync(new URL("../../../../public/sw.js", import.meta.url), "utf8"), { self, URL });

  let done;
  handlers.push({ data: { json: () => payload }, waitUntil: (work) => (done = work) });
  await done;

  return { messages, shown };
}

test("a visible dashboard is told, without a system notification", async () => {
  const { messages, shown } = await push({ visibility: "visible", payload: { title: "New order" } });
  assert.deepEqual(messages, [{ type: "indocia:push", forCustomer: false }]);
  assert.deepEqual(shown, []);
});

test("a hidden dashboard is told and notified", async () => {
  const { messages, shown } = await push({ visibility: "hidden", payload: { title: "New order" } });
  assert.deepEqual(messages, [{ type: "indocia:push", forCustomer: false }]);
  assert.deepEqual(shown, ["New order"]);
});

test("a shopper push is marked for the shopper feed", async () => {
  const { messages } = await push({
    visibility: "visible",
    payload: { title: "Order ready", customerNotification: true },
  });
  assert.deepEqual(messages, [{ type: "indocia:push", forCustomer: true }]);
});

test("the page and the worker agree on the message name", () => {
  const hook = readFileSync(new URL("../../../../components/common/use-push-refresh.js", import.meta.url), "utf8");
  assert.match(hook, /PUSH_MESSAGE = "indocia:push"/);
});
