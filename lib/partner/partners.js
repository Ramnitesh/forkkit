/* =========================================================
   PARTNERS & TEAMS

   The human layer of the partner program: who is in it, who
   recruited whom, and which merchant belongs to which partner.

   Three account types share one table:

     partner  - owns a team, earns the team-owner share and 20%
                on merchants they personally refer.
     manager  - recruited by a partner, may recruit agents; can
                also personally refer merchants at the agent rate.
     agent    - recruits merchants at the agent rate.

   Nobody here is a `users` row. Merchant logins are tenants-scoped;
   a partner or agent signs into the partner portal with the same
   OTP-verified PIN setup/recovery flow and a separate token role.

   Attribution is deliberately first-touch and immutable: the
   merchant_referrals row is written once at signup and the UNIQUE
   constraint on "tenantId" makes that a database guarantee, not a
   convention. Everything downstream (commission splits, earnings,
   fraud checks) reads that one row.
   ========================================================= */

export {
  PARTNER_ACCOUNT_TYPES,
  PARTNER_STATUSES,
  normalizePhone,
  mapAccount,
  getPartnerAccountById,
  getPartnerAccountByPhone,
  getPartnerAccountByCode,
  findTenantOwner,
  findTenantForOwnerPhone,
  linkPartnerToTenant,
  getLinkedTenant,
  approvePartnerAccount,
  rejectPartnerAccount,
  setPartnerAccountStatus,
  updatePartnerPayoutDetails,
} from "./partner-accounts.js";
export {
  DEFAULT_PARTNER_SETTINGS,
  mergePartnerSettings,
  getPartnerSettings,
  updatePartnerSettings,
  toPublicPartnerRates,
  getPublicPartnerRates,
  resolveSplit,
} from "./partner-settings.js";
export { registerPartner, recruiterRootId, createTeamMember } from "./partner-registration.js";
export {
  REFERRAL_STATUSES,
  parseReferralCookie,
  bindMerchantReferral,
  getMerchantReferral,
} from "./partner-referrals.js";
export {
  getVisibleTeam,
  listPartnerAccounts,
  listPartnerTeamsWithReferrals,
  listReferralsForAccount,
} from "./partner-directory.js";
