import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { sendBusinessPushTest } from "@/lib/messaging/notifications";

export const maxDuration = 30;

const TEST_NOTIFICATION_DELAY_MS = 12_000;

export async function POST(request) {
  const { user, error } = await requirePermission(request, [
    "orders",
    "customers",
  ]);

  if (error) return error;

  try {
    await new Promise((resolve) =>
      setTimeout(resolve, TEST_NOTIFICATION_DELAY_MS),
    );

    const result = await sendBusinessPushTest(user.tenantId, user.userId);

    if (!result.configured) {
      return err("Push notifications are not configured", 503);
    }

    if (result.subscriptions === 0) {
      return err(
        "This business device is not subscribed. Enable notifications on this device first.",
        409,
      );
    }

    if (result.delivered === 0) {
      return err(
        `Test push delivery failed${result.failureCode ? ` (HTTP ${result.failureCode})` : ""}. Check browser and device notification settings.`,
        502,
      );
    }

    return json({
      success: true,
      delivered: result.delivered,
      failed: result.failed,
    });
  } catch (caught) {
    console.error("Business push test failed:", caught);
    return err("Failed to send a test notification", 500);
  }
}
