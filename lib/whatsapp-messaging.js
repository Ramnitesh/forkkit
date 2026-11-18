/*
 * Manual WhatsApp template sends from the platform admin.
 *
 * Delivery goes through `createWhatsAppClient` from @hexatech-dev/shared,
 * which calls hexatech-platform's `POST /api/messaging/whatsapp/send`. That is
 * the same shared WhatsApp Business account used by the welcome message API -
 * deliberately not the Supabase SMS hook used for login OTPs.
 *
 * The client is **server-only** (it carries MESSAGING_API_KEY), so it is
 * constructed here and only ever called from the platform API route.
 */

import { createWhatsAppClient } from "@hexatech-dev/shared/whatsapp";

import { getDb } from "./mongodb";

export const WHATSAPP_MESSAGE_STATUSES = {
  pending: "pending",
  sent: "sent",
  delivered: "delivered",
  failed: "failed",
};

const DEFAULT_SENDERS = [{ id: "indocia", label: "Indocia (shared account)" }];

/*
 * `indocia_welcome` has one body placeholder (the recipient's name) and one
 * dynamic URL-button placeholder (the store slug). Meta checks counts per
 * component, so slug must go in a `button` component - adding it to bodyParams
 * returns 132000 "Number of parameters does not match".
 */
const DEFAULT_TEMPLATES = [
  {
    key: "indocia_welcome",
    label: "Welcome message",
    languageCode: "en_US",
    variables: [
      { key: "name", label: "Name", component: "body" },
      {
        key: "slug",
        label: "Slug (button URL)",
        component: "button",
        subType: "url",
        /* The URL button is the template's second button (index 1). */
        index: "1",
      },
    ],
  },
];

/*
 * Sender labels and templates are configured per deployment so adding one
 * does not need a code change. Both are JSON arrays in env vars; invalid JSON
 * falls back to the defaults above rather than breaking the admin page.
 */
function readJsonArray(raw, fallback) {
  if (!raw) return fallback;

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function getWhatsappMessagingConfig() {
  const senders = readJsonArray(
    process.env.INDOCIA_WHATSAPP_SENDERS,
    DEFAULT_SENDERS,
  )
    .map((sender) => ({
      id: String(sender?.id ?? sender?.key ?? "").trim(),
      label: String(sender?.label ?? sender?.name ?? sender?.id ?? "").trim(),
    }))
    .filter((sender) => sender.id && sender.label);

  const templates = readJsonArray(
    process.env.INDOCIA_WHATSAPP_TEMPLATES,
    DEFAULT_TEMPLATES,
  )
    .map((template) => ({
      key: String(template?.key ?? template?.id ?? "").trim(),
      label: String(
        template?.label ?? template?.name ?? template?.key ?? "",
      ).trim(),
      languageCode:
        String(
          template?.languageCode ?? template?.language ?? "en_US",
        ).trim() || "en_US",
      variables: (Array.isArray(template?.variables)
        ? template.variables
        : []
      ).map((variable) =>
        typeof variable === "string"
          ? {
              key: variable,
              label: variable,
              component: "body",
              subType: "url",
              index: "0",
            }
          : {
              key: String(variable?.key ?? variable?.name ?? "").trim(),
              label: String(variable?.label ?? variable?.name ?? "").trim(),
              component:
                String(variable?.component ?? variable?.placement ?? "body")
                  .trim()
                  .toLowerCase() || "body",
              subType:
                String(variable?.subType ?? variable?.sub_type ?? "url")
                  .trim()
                  .toLowerCase() || "url",
              index: String(variable?.index ?? "0"),
            },
      ),
    }))
    .filter((template) => template.key && template.label);

  return {
    /* The shared client has one WhatsApp Business account; sender is a label
     * kept for audit/config clarity, not a separate transport. */
    senders: senders.length ? senders : DEFAULT_SENDERS,
    templates: templates.length ? templates : DEFAULT_TEMPLATES,
  };
}

export function isWhatsappMessagingConfigured() {
  return Boolean(
    process.env.HEXATECH_PLATFORM_URL && process.env.MESSAGING_API_KEY,
  );
}

let whatsappClient;

function getClient() {
  if (!isWhatsappMessagingConfigured()) return null;

  if (!whatsappClient) {
    whatsappClient = createWhatsAppClient({
      baseUrl: process.env.HEXATECH_PLATFORM_URL,
      apiKey: process.env.MESSAGING_API_KEY,
      app: process.env.INDOCIA_WHATSAPP_APP || "indocia",
    });
  }

  return whatsappClient;
}

/**
 * Split named variables into the component buckets Meta expects.
 *
 * Body variables become positional `bodyParams`. Button variables (e.g. the
 * store slug in a dynamic URL button) become separate `button` components with
 * the URL suffix; putting them in bodyParams produces Meta error 132000.
 */
export function buildWhatsappTemplateParts(templateConfig, variables) {
  const bodyParams = [];
  const buttonGroups = new Map();

  for (const variable of templateConfig?.variables || []) {
    const value = String(variables?.[variable.key] ?? "");

    if (variable.component !== "button") {
      bodyParams.push(value);
      continue;
    }

    const subType = variable.subType || "url";
    const index = variable.index ?? "0";
    const key = `${subType}:${index}`;

    if (!buttonGroups.has(key)) {
      buttonGroups.set(key, {
        type: "button",
        sub_type: subType,
        index,
        parameters: [],
      });
    }

    /* Meta expects the dynamic URL suffix, not the full URL. */
    buttonGroups.get(key).parameters.push({ type: "text", text: value });
  }

  return { bodyParams, components: [...buttonGroups.values()] };
}

/**
 * Send one pre-approved template through hexatech-platform.
 *
 * `bodyParams` are the body placeholders; `components` are the other
 * variable-bearing components (dynamic URL buttons, header variables, etc.).
 *
 * Resolves to `{ ok: true, messageId }` or
 * `{ ok: false, error, status, retryable }` - the shared client never throws.
 */
export async function sendWhatsappTemplate({
  to,
  templateName,
  bodyParams = [],
  components = [],
  languageCode = "en_US",
}) {
  const client = getClient();

  if (!client) {
    return {
      ok: false,
      error:
        "WhatsApp messaging is not configured. Set HEXATECH_PLATFORM_URL and MESSAGING_API_KEY.",
      status: null,
      retryable: false,
    };
  }

  const payload = {
    to,
    templateName,
    languageCode,
    bodyParams: bodyParams.map((value) => String(value ?? "")),
    ...(components.length ? { components } : {}),
  };

  /* Never log the Authorization header / MESSAGING_API_KEY. */
  console.log("[whatsapp] outgoing request", {
    endpoint: `${process.env.HEXATECH_PLATFORM_URL.replace(/\/+$/, "")}/api/messaging/whatsapp/send`,
    app: process.env.INDOCIA_WHATSAPP_APP || "indocia",
    body: payload,
  });

  const result = await client.sendTemplate(payload);

  console.log("[whatsapp] api response", result);

  return result;
}

/* Record the attempt before sending so an early delivery callback can find it. */
export async function recordWhatsappMessage({
  recipientType,
  recipientId,
  recipientLabel,
  phone,
  sender,
  template,
  variables,
  status = WHATSAPP_MESSAGE_STATUSES.pending,
  error = null,
  sentBy = null,
  providerMessageId = null,
}) {
  const db = getDb();

  const { rows } = await db.query(
    `
      INSERT INTO whatsapp_messages (
        "recipientType", "recipientId", "recipientLabel", phone,
        sender, template, variables, status, error, "sentBy", "providerMessageId"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id, status, "sentAt"
    `,
    [
      recipientType,
      recipientId || null,
      recipientLabel || null,
      phone,
      sender,
      template,
      JSON.stringify(variables || {}),
      status,
      error,
      sentBy,
      providerMessageId,
    ],
  );

  return rows[0];
}

/* `messageId` accepts either our internal UUID or the provider's message id. */
export async function updateWhatsappMessageStatus({
  messageId,
  status,
  error = null,
  providerMessageId = null,
}) {
  const db = getDb();

  const { rows } = await db.query(
    `
      UPDATE whatsapp_messages
      SET
        status = $2,
        error = $3,
        "providerMessageId" = COALESCE($4, "providerMessageId"),
        "deliveredAt" = CASE
          WHEN $2 = 'delivered' AND "deliveredAt" IS NULL THEN NOW()
          ELSE "deliveredAt"
        END
      WHERE id::text = $1 OR "providerMessageId" = $1
      RETURNING id, status, "deliveredAt"
    `,
    [messageId, status, error, providerMessageId],
  );

  return rows[0] || null;
}

export async function listWhatsappMessageHistory(limit = 50) {
  const db = getDb();

  const { rows } = await db.query(
    `
      SELECT
        id,
        "recipientType",
        "recipientLabel",
        phone,
        sender,
        template,
        variables,
        status,
        error,
        "sentBy",
        "providerMessageId",
        "sentAt",
        "deliveredAt"
      FROM whatsapp_messages
      ORDER BY "sentAt" DESC
      LIMIT $1
    `,
    [Math.min(Math.max(Number(limit) || 50, 1), 200)],
  );

  return rows;
}
