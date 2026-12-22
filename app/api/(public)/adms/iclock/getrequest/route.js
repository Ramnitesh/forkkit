import { requireAdmsDevice } from "@/api/_lib/adms-device";

/* The device polls here for commands; we never send any. */
export async function GET(request) {
  const { response } = await requireAdmsDevice(request);
  if (response) return response;

  return new Response("OK", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
