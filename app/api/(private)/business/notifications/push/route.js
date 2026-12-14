import { json, refuseBody } from "@/api/_lib/helpers";
import { requireAuth, requirePermission } from "@/api/_lib/auth";
import {
  getBusinessNotificationSound,
  removePushSubscription,
  saveBusinessNotificationSound,
  savePushSubscription,
} from "@/lib/messaging/notifications";
import { isNotificationSound } from "@/lib/notification-sounds";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const PUSH_SERVICE_HOSTS = new Set([
  "android.googleapis.com",
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
]);

function isValidSubscription(subscription) {
  if (
    !subscription ||
    typeof subscription !== "object" ||
    typeof subscription.endpoint !== "string" ||
    subscription.endpoint.length > 2048 ||
    typeof subscription.keys?.p256dh !== "string" ||
    subscription.keys.p256dh.length > 200 ||
    typeof subscription.keys?.auth !== "string" ||
    subscription.keys.auth.length > 100
  ) {
    return false;
  }

  try {
    const endpoint = new URL(subscription.endpoint);
    const supportedHost =
      PUSH_SERVICE_HOSTS.has(endpoint.hostname) ||
      endpoint.hostname.endsWith(".notify.windows.com");

    return endpoint.protocol === "https:" && supportedHost;
  } catch {
    return false;
  }
}

/**
 * Returns the public VAPID key used by this browser to create a push
 * subscription. The private key is never sent to the client.
 */
export async function GET(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY || null;
  const enabled = Boolean(
    publicKey &&
      process.env.WEB_PUSH_PRIVATE_KEY &&
      process.env.WEB_PUSH_SUBJECT,
  );

  try {
    const soundPreference = await getBusinessNotificationSound(
      user.tenantId,
      user.userId,
    );

    return json({
      enabled,
      publicKey: enabled ? publicKey : null,
      soundPreference,
    });
  } catch (caught) {
    console.error("Push preference read failed:", caught);
    return json({ error: "Could not load notification settings" }, 500);
  }
}

export async function PATCH(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }
  const invalid = refuseBody(privateBodies.pushSoundPreference, body);
  if (invalid) return invalid;

  if (!isNotificationSound(body?.soundPreference)) {
    return json({ error: "Invalid notification sound preference" }, 400);
  }

  try {
    await saveBusinessNotificationSound(
      user.tenantId,
      user.userId,
      body.soundPreference,
    );

    return json({
      success: true,
      soundPreference: body.soundPreference,
    });
  } catch (caught) {
    console.error("Push preference save failed:", caught);
    return json({ error: "Could not save notification settings" }, 500);
  }
}

export async function POST(request) {
  const { user, error } = await requirePermission(request, [
    "orders",
    "customers",
  ]);

  if (error) return error;

  if (
    !process.env.WEB_PUSH_PUBLIC_KEY ||
    !process.env.WEB_PUSH_PRIVATE_KEY ||
    !process.env.WEB_PUSH_SUBJECT
  ) {
    return json({ error: "Push notifications are not configured" }, 503);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }
  const invalid = refuseBody(privateBodies.pushSubscribe, body);
  if (invalid) return invalid;

  if (!isValidSubscription(body?.subscription)) {
    return json({ error: "Invalid push subscription" }, 400);
  }

  try {
    await savePushSubscription(user.tenantId, user.userId, body.subscription);

    return json({ success: true });
  } catch (caught) {
    console.error("Push subscription save failed:", caught);
    return json({ error: "Failed to enable push notifications" }, 500);
  }
}

export async function DELETE(request) {
  /*
   * Removing this device's subscription only touches rows scoped to the
   * signed-in user, so any authenticated business user may do it - including
   * a staff member whose order/customer grant was revoked after they had
   * enabled notifications. Logging out must not be blocked by a stale grant.
   */
  const { user, error } = await requireAuth(request);

  if (error) return error;

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }
  const invalid = refuseBody(privateBodies.pushRemove, body);
  if (invalid) return invalid;

  const endpoint = body?.endpoint;

  if (
    typeof endpoint !== "string" ||
    endpoint.length > 2048 ||
    !endpoint.startsWith("https://")
  ) {
    return json({ error: "Invalid push subscription endpoint" }, 400);
  }

  try {
    await removePushSubscription(user.tenantId, user.userId, endpoint);

    return json({ success: true });
  } catch (caught) {
    console.error("Push subscription removal failed:", caught);
    return json({ error: "Failed to disable push notifications" }, 500);
  }
}
