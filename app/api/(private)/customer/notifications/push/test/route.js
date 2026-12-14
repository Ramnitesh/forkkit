import { json, err } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import { sendCustomerPushTest } from "@/lib/messaging/notifications";

export async function POST(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    const result = await sendCustomerPushTest(
      customer.tenantId,
      customer.customerId,
    );

    if (!result.configured) {
      return err("Push notifications are not configured", 503);
    }

    if (result.subscriptions === 0) {
      return err(
        "This device is not subscribed. Allow notifications and enable them again.",
        409,
      );
    }

    if (result.delivered === 0) {
      return err(
        `Push delivery failed${result.failureCode ? ` (HTTP ${result.failureCode})` : ""}. Re-enable notifications on this device and check browser notification settings.`,
        502,
      );
    }

    return json({
      success: true,
      delivered: result.delivered,
      failed: result.failed,
    });
  } catch (caught) {
    console.error("Customer push test failed:", caught);
    return err("Failed to send a test notification", 500);
  }
}
