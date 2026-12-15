/*
 * WhatsApp templates sent by an admin. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import { normalizePhone } from "@/lib/core/phone";
import {
  getWhatsappMessagingConfig,
  isWhatsappMessagingConfigured,
  buildWhatsappTemplateParts,
  sendWhatsappTemplate,
  recordWhatsappMessage,
  updateWhatsappMessageStatus,
  listWhatsappMessageHistory,
  WHATSAPP_MESSAGE_STATUSES,
} from "@/lib/messaging/whatsapp-messaging";
import { logPlatformAction, PLATFORM_AUDIT_ACTIONS } from "@/lib/platform/platform-audit";
import { json, normalizeText } from "@/api/_lib/platform/shared";

export async function messagingGet(context) {
  const { url, action } = context;

  /* =====================================================
     WHATSAPP MESSAGING CONFIG

     Senders and templates are deployment configuration, not rows in the
     database - the hook in hexatech-platform owns the actual templates.
     Returning the config lets the admin UI render dropdowns and the exact
     variable fields each template expects.
  ===================================================== */

  if (action === "whatsapp-messaging-config") {
    return json(getWhatsappMessagingConfig());
  }

  if (action === "whatsapp-message-history") {
    return json({
      messages: await listWhatsappMessageHistory(
        url.searchParams.get("limit") || 50,
      ),
    });
  }
}

export async function messagingPost(context) {
  const { body, auth, db, action, tenantId } = context;

  /* =====================================================
     SEND WHATSAPP TEMPLATE (manual, admin-only)

     Recipients are platform-level identities: a store (tenant) or a
     platform user. The number and default variable values are resolved
     server-side - the browser only chooses the recipient, sender,
     template and fills that template's variables.
  ===================================================== */

  if (action === "send-whatsapp-message") {
    const recipientType = body.recipientType === "user" ? "user" : "tenant";
    const recipientId = normalizeText(body.recipientId);
    const sender = normalizeText(body.sender);
    const templateKey = normalizeText(body.template);
    const rawVariables =
      body.variables &&
      typeof body.variables === "object" &&
      !Array.isArray(body.variables)
        ? body.variables
        : {};

    if (!recipientId) {
      return json({ error: "Choose a recipient." }, 400);
    }

    if (!sender || !templateKey) {
      return json({ error: "Choose a sender and a template." }, 400);
    }

    const config = getWhatsappMessagingConfig();
    const senderConfig = config.senders.find((item) => item.id === sender);
    const templateConfig = config.templates.find(
      (item) => item.key === templateKey,
    );

    if (!senderConfig) {
      return json({ error: "Unknown WhatsApp sender." }, 400);
    }

    if (!templateConfig) {
      return json({ error: "Unknown WhatsApp template." }, 400);
    }

    let recipient;
    let phone;
    let defaults = {};

    if (recipientType === "tenant") {
      const result = await db.query(
        `SELECT id, name, slug, phone, "whatsappNumber"
             FROM tenants WHERE id = $1`,
        [recipientId],
      );

      recipient = result.rows[0];

      if (!recipient) {
        return json({ error: "Store not found." }, 404);
      }

      phone = recipient.whatsappNumber || recipient.phone;
      defaults = { name: recipient.name, slug: recipient.slug };
    } else {
      const result = await db.query(
        `SELECT u.id, u.name, u.email, u.phone, t.slug AS "tenantSlug"
             FROM users u
             LEFT JOIN tenants t ON t.id = u."tenantId"
            WHERE u.id = $1`,
        [recipientId],
      );

      recipient = result.rows[0];

      if (!recipient) {
        return json({ error: "User not found." }, 404);
      }

      phone = recipient.phone;
      defaults = {
        name: recipient.name || recipient.email,
        slug: recipient.tenantSlug,
      };
    }

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return json(
        { error: "This recipient has no valid WhatsApp number on file." },
        400,
      );
    }

    if (!isWhatsappMessagingConfigured()) {
      return json(
        {
          error:
            "WhatsApp messaging is not configured. Set HEXATECH_PLATFORM_URL and HEXATECH_PLATFORM_API_KEY.",
        },
        503,
      );
    }

    /*
     * The admin can override any variable; blanks fall back to the
     * recipient's own record so a store's name/slug are pre-filled by
     * default without trusting the browser to send them.
     */
    const variables = {};

    for (const variable of templateConfig.variables) {
      const value =
        normalizeText(rawVariables[variable.key]) ||
        normalizeText(defaults[variable.key]);

      if (!value) {
        return json(
          { error: `${variable.label} is required for this template.` },
          400,
        );
      }

      variables[variable.key] = value;
    }

    const { bodyParams, components } = buildWhatsappTemplateParts(
      templateConfig,
      variables,
    );

    const recipientLabel =
      recipient.name || recipient.email || recipient.slug || cleanPhone;

    /*
     * Insert the row before sending so a delivery callback that arrives
     * quickly can still find it. History logging is best-effort - a logging
     * failure must not stop an otherwise valid send.
     */
    const record = await recordWhatsappMessage({
      recipientType,
      recipientId,
      recipientLabel,
      phone: cleanPhone,
      sender: senderConfig.id,
      template: templateConfig.key,
      variables,
      sentBy: auth.user?.id || auth.user?.email || null,
    }).catch((error) => {
      console.error("PLATFORM WHATSAPP LOG ERROR:", error);
      return null;
    });

    let result;

    try {
      result = await sendWhatsappTemplate({
        to: cleanPhone,
        templateName: templateConfig.key,
        bodyParams,
        components,
        languageCode: templateConfig.languageCode,
      });
    } catch (error) {
      console.error("PLATFORM WHATSAPP SEND ERROR:", error);

      result = {
        ok: false,
        error: error?.message || "WhatsApp could not be sent.",
        status: null,
        retryable: true,
      };
    }

    if (!result?.ok) {
      if (record?.id) {
        await updateWhatsappMessageStatus({
          messageId: record.id,
          status: WHATSAPP_MESSAGE_STATUSES.failed,
          error: result?.error || "WhatsApp could not be sent.",
        }).catch(() => {});
      }

      return json(
        {
          error: result?.error || "WhatsApp could not be sent.",
          retryable: Boolean(result?.retryable),
        },
        502,
      );
    }

    if (record?.id) {
      await updateWhatsappMessageStatus({
        messageId: record.id,
        status: WHATSAPP_MESSAGE_STATUSES.sent,
        providerMessageId: result.messageId || null,
      }).catch(() => {});
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.whatsapp_template_sent,
      user: auth.user,
      targetType: recipientType,
      targetId: recipientId,
      targetLabel: recipientLabel,
      summary: `Sent ${templateConfig.key} to ${recipientLabel}`,
      detail: {
        messageId: record?.id || null,
        providerMessageId: result.messageId || null,
        sender: senderConfig.id,
        template: templateConfig.key,
        variables,
        phone: cleanPhone,
      },
    });

    return json({
      success: true,
      messageId: record?.id || null,
      providerMessageId: result.messageId || null,
      sender: senderConfig.id,
      template: templateConfig.key,
    });
  }
}
