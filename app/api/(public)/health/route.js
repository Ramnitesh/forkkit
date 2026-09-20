import { json } from "@/api/_lib/helpers";

export async function GET() {
  return json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
}