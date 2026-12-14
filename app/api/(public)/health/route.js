import { json } from "@/api/_lib/helpers";
import { getDb } from "@/lib/core/mongodb";
import { getDeploymentInfo } from "@/lib/core/deployment-info.mjs";

export async function GET() {
  let databaseStatus = "ok";

  try {
    await getDb().query("SELECT 1");
  } catch (error) {
    databaseStatus = "degraded";
    console.error("Health database check failed:", error);
  }

  return json(
    {
      status: databaseStatus === "ok" ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      database: {
        status: databaseStatus,
      },
      deployment: getDeploymentInfo(),
    },
    databaseStatus === "ok" ? 200 : 503,
  );
}