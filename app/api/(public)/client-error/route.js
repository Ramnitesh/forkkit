import { errorRecorder } from "@/lib/core/server-error-tracking";
import { json } from "@/api/_lib/helpers";
import { readPublicBody } from "@/api/_lib/public-limit";

const text = (value, limit) => (typeof value === "string" ? value.slice(0, limit) : "");

/** A page crash reported by the browser's error screen. */
export async function POST(request) {
  const { body, refused } = await readPublicBody(request, "client-error");
  if (refused) return refused;

  const message = text(body?.message, 500);
  if (!message) return json({ error: "Invalid request body" }, 400);

  const error = new Error(message);
  error.stack = text(body?.stack, 4000);
  await errorRecorder()({ kind: "browser", error, path: text(body?.path, 500) });

  return json({ success: true });
}
