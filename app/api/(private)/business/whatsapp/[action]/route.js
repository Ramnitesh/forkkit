import { z } from "zod";

import { json, err, parseJsonRequest } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { ensureSchema } from "@/lib/core/mongodb";
import { getBusinessWhatsappClient } from "@/lib/messaging/whatsapp-business/client";
import { sendCustomerTemplate } from "@/lib/messaging/whatsapp-business/send";
import { saveConnection } from "@/lib/messaging/whatsapp-business/connection-store";

import { platformError } from "@/lib/messaging/whatsapp-business/errors";

import { WHATSAPP_CONNECT_KEY } from "@/lib/business/modules";

const OWNERS = ["owner", "super_admin"];

/* Forwarded to the platform exactly as the Facebook SDK delivered it. */
const signupBody = z.object({
  code: z.string().min(1).max(2048),
  sessionInfo: z.object({}).passthrough(),
});

/* The browser never talks to the platform; each action is a thin forward. */
const testBody = z.object({ to: z.string().min(5).max(32) });

const GET_ACTIONS = {
  config: (client) => client.connections.getSignupConfig(),
  templates: (client, tenantId) => client.templates.list(tenantId),
};

const POST_ACTIONS = {
  connect: (client, tenantId) => client.connections.reconnect(tenantId),
  reconcile: (client, tenantId) => client.connections.reconcile(tenantId),
  sync: (client, tenantId) => client.templates.sync(tenantId),
};

async function run(request, params, actions) {
  const { user, error } = await requireModule(request, WHATSAPP_CONNECT_KEY, null, "read", OWNERS);
  if (error) return { error };

  const { action } = await params;
  const handler = actions[action];
  if (!handler) return { error: err("Not found", 404) };

  const client = getBusinessWhatsappClient();
  if (!client) return { error: err("WhatsApp is not set up on this server", 503) };

  return { user, client, action, handler };
}

/** GET /api/business/whatsapp/{config|templates} */
export async function GET(request, { params }) {
  const ctx = await run(request, params, GET_ACTIONS);
  if (ctx.error) return ctx.error;

  try {
    const result = await ctx.handler(ctx.client, ctx.user.tenantId);
    return result.ok ? json({ data: result.data }) : platformError(result);
  } catch (e) {
    console.error("WhatsApp request error:", e);
    return err("WhatsApp request failed", 500);
  }
}

/** POST /api/business/whatsapp/{connect|signup|reconcile|sync} */
export async function POST(request, { params }) {
  const ctx = await run(request, params, { ...POST_ACTIONS, signup: true, test: true });
  if (ctx.error) return ctx.error;

  const { user, client, action } = ctx;

  try {
    let result;

    if (action === "signup") {
      const { data, error } = await parseJsonRequest(request, signupBody);
      if (error) return error;

      /* The code is single-use: forward it and keep nothing. */
      result = await client.connections.complete(user.tenantId, data);
    } else if (action === "test") {
      const { data, error } = await parseJsonRequest(request, testBody);
      if (error) return error;

      /* A real send from the business's own number, so the owner can see it land. */
      result = await sendCustomerTemplate({
        tenantId: user.tenantId,
        to: data.to,
        templateName: "indocia_order_update",
        languageCode: "en",
        params: {
          first_name: "there",
          order_ref: "TEST-1",
          order_status: "a test message",
        },
        idempotencyKey: `test-${user.tenantId}-${Date.now()}`,
      });
    } else {
      result = await ctx.handler(client, user.tenantId);
    }

    if (!result.ok) return platformError(result);

    if (["connect", "signup", "reconcile"].includes(action)) {
      await ensureSchema();
      await saveConnection(user.tenantId, result.data);
    }

    return json({ data: result.data });
  } catch (e) {
    console.error("WhatsApp action error:", e);
    return err("WhatsApp request failed", 500);
  }
}
