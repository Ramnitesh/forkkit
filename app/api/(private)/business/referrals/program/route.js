import { getDb, ensureSchema } from "@/lib/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { getOrCreateProgram, saveProgram, REFERRAL_FEATURE_KEY } from "@/lib/referrals";

/**
 * GET /api/business/referrals/program
 *
 * The tenant's referral settings. Creates a defaults row on first read so
 * the panel always has something to render.
 */
export async function GET(request) {
  try {
    const { user, error } = await requireModule(
      request,
      REFERRAL_FEATURE_KEY,
      "referrals",
      "read",
    );
    if (error) return error;

    await ensureSchema();

    const program = await getOrCreateProgram(user.tenantId);

    return json({ program });
  } catch (e) {
    console.error("Referral program load error:", e);
    return err("Failed to load referral settings", 500);
  }
}

/**
 * PUT /api/business/referrals/program
 *
 * Body: { isActive?, referrerRewardAmount?, referredRewardAmount?,
 *         minOrderValue?, attributionWindowDays?, qualifiesOn?, requirePaid? }
 *
 * Only the keys present are written, and every value is clamped inside
 * saveProgram, so the client cannot store a negative reward.
 */
export async function PUT(request) {
  try {
    const { user, error } = await requireModule(
      request,
      REFERRAL_FEATURE_KEY,
      "referrals",
      "edit",
    );
    if (error) return error;

    await ensureSchema();

    const body = await request.json();

    const result = await saveProgram(user.tenantId, body || {});
    if (!result.ok) return err(result.error || "Nothing to update", 400);

    return json({ success: true, program: result.program });
  } catch (e) {
    console.error("Referral program save error:", e);
    return err("Failed to save referral settings", 500);
  }
}
