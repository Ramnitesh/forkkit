import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePartner } from "@/api/_lib/partner-auth";
import { createTeamMember, getVisibleTeam } from "@/lib/partner/partners";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET  /api/partner/team  - everyone the caller may see.
 * POST /api/partner/team  - recruit a manager (by a partner) or an
 *                           agent (by a partner or a manager).
 */
export async function GET(request) {
  const auth = await requirePartner(request);

  if (auth.error) return auth.error;

  const team = await getVisibleTeam(auth.account);

  return json({
    team: team.map((member) => ({
      id: member.id,
      name: member.name,
      phone: member.phone,
      accountType: member.accountType,
      status: member.status,
      referralCode: member.referralCode,
      managerId: member.managerId,
      createdAt: member.createdAt,
    })),
    canRecruit: auth.account.accountType !== "agent",
  });
}

export async function POST(request) {
  const auth = await requirePartner(request);

  if (auth.error) return auth.error;

  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }
  const invalid = refuseBody(privateBodies.partnerMember, body);
  if (invalid) return invalid;

  const result = await createTeamMember({
    recruiter: auth.account,
    accountType: String(body?.accountType || "").trim(),
    name: body?.name,
    phone: body?.phone,
    email: body?.email,
  });

  if (!result.ok) {
    return err(result.error || "Could not add the team member.", 400);
  }

  return json(
    {
      success: true,
      member: {
        id: result.account.id,
        name: result.account.name,
        accountType: result.account.accountType,
        referralCode: result.account.referralCode,
        status: result.account.status,
      },
    },
    201,
  );
}
