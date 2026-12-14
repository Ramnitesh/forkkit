/*
 * Commission settings, the rates shown to partners, and who is paid for a
 * referral.
 */
import { getDb, ensureSchema } from "../core/mongodb.js";
import { cleanText } from "./partner-accounts.js";

/** Conservative defaults; the platform admin can override every key. */
export const DEFAULT_PARTNER_SETTINGS = {
  /* Split of a commission. Defaults sum to 20% for agent-recruited
   * merchants and 20% for direct partner referrals. */
  directPartnerRate: 0.2,
  agentRate: 0.15,
  teamOwnerRate: 0.05,
  managerRate: 0,

  /* What earns commission at all. */
  commissionOnFeatures: true,
  excludedFeatureKeys: [],

  minPaymentAmount: 1,

  /* Rules. */
  attributionWindowDays: 30,
  qualificationHoldDays: 7,
  payoutMinimum: 100,
  requirePartnerApproval: true,
};

/** Merge stored settings over the defaults so a new key is never missing. */
export function mergePartnerSettings(stored) {
  const base = { ...DEFAULT_PARTNER_SETTINGS };

  if (stored && typeof stored === "object") {
    for (const key of Object.keys(base)) {
      if (stored[key] !== undefined && stored[key] !== null) {
        base[key] = stored[key];
      }
    }
  }

  base.excludedFeatureKeys = Array.isArray(base.excludedFeatureKeys)
    ? base.excludedFeatureKeys.map((key) => String(key))
    : [];

  return base;
}

export async function getPartnerSettings() {
  await ensureSchema();

  const db = getDb();

  const { rows } = await db.query(
    `SELECT settings FROM partner_commission_settings WHERE id = 'default' LIMIT 1`,
  );

  return mergePartnerSettings(rows[0]?.settings);
}

/**
 * Persist a partial settings patch. Only known keys are accepted, and
 * every numeric rate is clamped to [0, 1] so a typo of "20" cannot
 * write a 2000% commission.
 */
export async function updatePartnerSettings(patch, updatedBy = null) {
  await ensureSchema();

  const db = getDb();

  const current = await getPartnerSettings();

  const next = { ...current };

  const rateKeys = [
    "directPartnerRate",
    "agentRate",
    "teamOwnerRate",
    "managerRate",
  ];

  for (const key of rateKeys) {
    if (patch[key] !== undefined && patch[key] !== null && patch[key] !== "") {
      const value = Number(patch[key]);
      if (Number.isFinite(value)) {
        next[key] = Math.min(1, Math.max(0, value));
      }
    }
  }

  for (const key of ["commissionOnFeatures", "requirePartnerApproval"]) {
    if (patch[key] !== undefined && patch[key] !== null) {
      next[key] = Boolean(patch[key]);
    }
  }

  for (const key of ["minPaymentAmount", "payoutMinimum"]) {
    if (patch[key] !== undefined && patch[key] !== null && patch[key] !== "") {
      const value = Number(patch[key]);
      if (Number.isFinite(value) && value >= 0) next[key] = value;
    }
  }

  for (const key of ["attributionWindowDays", "qualificationHoldDays"]) {
    if (patch[key] !== undefined && patch[key] !== null && patch[key] !== "") {
      const value = Math.floor(Number(patch[key]));
      if (Number.isFinite(value) && value >= 0) next[key] = value;
    }
  }

  if (Array.isArray(patch.excludedFeatureKeys)) {
    next.excludedFeatureKeys = patch.excludedFeatureKeys
      .map((key) => cleanText(key, 80))
      .filter(Boolean);
  }

  await db.query(
    `
      UPDATE partner_commission_settings
      SET settings = $1::jsonb,
          "updatedBy" = $2,
          "updatedAt" = $3
      WHERE id = 'default'
    `,
    [JSON.stringify(next), updatedBy, new Date().toISOString()],
  );

  return next;
}

/**
 * The commission rates as the partner portal shows them: whole percentages
 * (numbers an admin recognises) plus the payout rules and qualifying
 * thresholds. Every money-critical field still comes from
 * `getPartnerSettings()` at commission time - this is display only.
 */
export function toPublicPartnerRates(settings) {
  const percent = (value) => Math.round(Number(value || 0) * 100);

  return {
    direct: percent(settings?.directPartnerRate),
    agent: percent(settings?.agentRate),
    teamOwner: percent(settings?.teamOwnerRate),
    manager: percent(settings?.managerRate),
    holdDays: Math.max(
      0,
      Math.floor(Number(settings?.qualificationHoldDays) || 0),
    ),
    payoutMinimum: Number(settings?.payoutMinimum) || 0,
    commissionOnFeatures: settings?.commissionOnFeatures !== false,
  };
}

/** The display rates straight from the stored settings. */
export async function getPublicPartnerRates() {
  return toPublicPartnerRates(await getPartnerSettings());
}

/**
 * The people who should be paid for a merchant referral, resolved to
 * { accountId, type, rateKey }. Kept in one place so the commission
 * engine and the admin preview agree on who gets what.
 */
export function resolveSplit(referral, settings) {
  const splits = [];

  if (!referral) return splits;

  const isDirect =
    !referral.agentAccountId || referral.accountId === referral.teamOwnerId;

  if (isDirect) {
    splits.push({
      accountId: referral.accountId,
      type: "direct",
      rate: Number(settings.directPartnerRate || 0),
    });

    return splits;
  }

  splits.push({
    accountId: referral.agentAccountId,
    type: "agent",
    rate: Number(settings.agentRate || 0),
  });

  if (referral.teamOwnerId) {
    splits.push({
      accountId: referral.teamOwnerId,
      type: "team_owner",
      rate: Number(settings.teamOwnerRate || 0),
    });
  }

  if (referral.managerId && Number(settings.managerRate || 0) > 0) {
    splits.push({
      accountId: referral.managerId,
      type: "manager",
      rate: Number(settings.managerRate || 0),
    });
  }

  return splits;
}
