import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { paymentsReport, readInstant, salesReport, staffReport } from "@/lib/business/reports/report-queries";

const REPORTS = { sales: salesReport, payments: paymentsReport, staff: staffReport };

/**
 * GET /api/business/reports?type=sales|payments|staff&from=<iso>&to=<iso>&outletId=
 *
 * Owner and manager only. `from` is inclusive and `to` exclusive; leave both off
 * for all time.
 */
export async function GET(request) {
  const { user, error } = await requireAuth(request, ["owner", "manager", "super_admin"]);

  if (error) return error;

  const params = new URL(request.url).searchParams;
  const report = REPORTS[params.get("type") || "sales"];

  if (!report) return err("Unknown report", 400);

  try {
    const data = await report(getDb(), {
      tenantId: user.tenantId,
      outletId: params.get("outletId") && params.get("outletId") !== "all" ? params.get("outletId") : null,
      from: readInstant(params.get("from")),
      to: readInstant(params.get("to")),
    });

    return json(data);
  } catch (e) {
    console.error("Report error:", e);
    return err("Failed to load the report", 500);
  }
}
