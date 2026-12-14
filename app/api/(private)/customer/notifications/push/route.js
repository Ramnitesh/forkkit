import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import {
  hasCustomerPushSubscription,
  removeCustomerPushSubscription,
  saveCustomerPushSubscription,
} from "@/lib/messaging/notifications";
import { ROOT_DOMAIN } from "@/lib/business/navigation";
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

export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  const enabled = Boolean(
    process.env.WEB_PUSH_PUBLIC_KEY &&
      process.env.WEB_PUSH_PRIVATE_KEY &&
      process.env.WEB_PUSH_SUBJECT,
  );

  try {
    const subscribed = await hasCustomerPushSubscription(
      customer.tenantId,
      customer.customerId,
    );

    return json({
      enabled,
      subscribed,
      publicKey: enabled ? process.env.WEB_PUSH_PUBLIC_KEY : null,
    });
  } catch (caught) {
    console.error("Customer push status check failed:", caught);
    return err("Could not check notification subscription", 500);
  }
}

export async function POST(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  if (
    !process.env.WEB_PUSH_PUBLIC_KEY ||
    !process.env.WEB_PUSH_PRIVATE_KEY ||
    !process.env.WEB_PUSH_SUBJECT
  ) {
    return err("Push notifications are not configured", 503);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }
  const invalid = refuseBody(privateBodies.pushSubscribe, body);
  if (invalid) return invalid;

  if (!isValidSubscription(body?.subscription)) {
    return err("Invalid push subscription", 400);
  }

  try {
    const hostname = new URL(request.url).hostname;
    const usesTenantPath =
      hostname === ROOT_DOMAIN || hostname === `www.${ROOT_DOMAIN}`;
    const linkPrefix =
      usesTenantPath && customer.tenantSlug
        ? `/t/${encodeURIComponent(customer.tenantSlug)}`
        : "";

    await saveCustomerPushSubscription(
      customer.tenantId,
      customer.customerId,
      body.subscription,
      linkPrefix,
    );

    return json({ success: true });
  } catch (caught) {
    console.error("Customer push subscription save failed:", caught);
    return err("Failed to enable push notifications", 500);
  }
}

export async function DELETE(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }
  const invalid = refuseBody(privateBodies.pushRemove, body);
  if (invalid) return invalid;

  const endpoint = body?.endpoint;

  if (
    typeof endpoint !== "string" ||
    endpoint.length > 2048 ||
    !endpoint.startsWith("https://")
  ) {
    return err("Invalid push subscription endpoint", 400);
  }

  try {
    await removeCustomerPushSubscription(
      customer.tenantId,
      customer.customerId,
      endpoint,
    );

    return json({ success: true });
  } catch (caught) {
    console.error("Customer push subscription removal failed:", caught);
    return err("Failed to disable push notifications", 500);
  }
}
