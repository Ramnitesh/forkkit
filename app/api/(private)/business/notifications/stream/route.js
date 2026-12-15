import { requirePermission } from "@/api/_lib/auth";
import { subscribeNotifications } from "@/lib/messaging/notification-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HEARTBEAT_MS = 25000;

/**
 * GET /api/business/notifications/stream - server-sent events.
 *
 * Sends one `notification` event whenever the tenant gets a new notification.
 * The event has no payload; the page then loads the feed, so what a user may
 * see (a staff member's assigned orders) is still decided by the feed route.
 * Comment lines every 25 s keep the connection from being closed as idle.
 */
export async function GET(request) {
  const { user, error } = await requirePermission(request, ["orders", "customers"]);
  if (error) return error;

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (text) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };

      const unsubscribe = subscribeNotifications(user.tenantId, () =>
        send("event: notification\ndata: {}\n\n"),
      );
      const heartbeat = setInterval(() => send(": keep-alive\n\n"), HEARTBEAT_MS);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      };

      request.signal.addEventListener("abort", cleanup);
      send("retry: 5000\n\n: connected\n\n");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
