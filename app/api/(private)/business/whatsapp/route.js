import { json, err } from "@/api/_lib/helpers";
import { platformError } from "@/lib/messaging/whatsapp-business/errors";
import { requireAuth } from "@/api/_lib/auth";
import { ensureSchema } from "@/lib/core/mongodb";
import {
  getBusinessWhatsappClient,
  isBusinessWhatsappConfigured,
} from "@/lib/messaging/whatsapp-business/client";
import {
  getStoredConnection,
  saveConnection,
} from "@/lib/messaging/whatsapp-business/connection-store";

const OWNERS = ["owner", "super_admin"];

/** GET /api/business/whatsapp - the connection, refreshed from the platform. */
export async function GET(request) {
  const { user, error } = await requireAuth(request, OWNERS);
  if (error) return error;

  try {
    await ensureSchema();

    const configured = isBusinessWhatsappConfigured();
    if (!configured) return json({ configured, connection: null });

    const result = await getBusinessWhatsappClient().connections.get(user.tenantId);

    if (!result.ok) {
      /* The platform is down: show what we last knew rather than nothing. */
      return json({
        configured,
        stale: true,
        connection: await getStoredConnection(user.tenantId),
      });
    }

    await saveConnection(user.tenantId, result.data);

    return json({ configured, connection: result.data });
  } catch (e) {
    console.error("WhatsApp connection load error:", e);
    return err("Failed to load WhatsApp connection", 500);
  }
}

/** DELETE /api/business/whatsapp - disconnect; a new signup is needed after. */
export async function DELETE(request) {
  const { user, error } = await requireAuth(request, OWNERS);
  if (error) return error;

  const client = getBusinessWhatsappClient();
  if (!client) return err("WhatsApp is not set up on this server", 503);

  try {
    const result = await client.connections.disconnect(user.tenantId);
    if (!result.ok) return platformError(result);

    await ensureSchema();
    await saveConnection(user.tenantId, { status: "disconnected" });

    return json({ connection: result.data });
  } catch (e) {
    console.error("WhatsApp disconnect error:", e);
    return err("Failed to disconnect WhatsApp", 500);
  }
}
