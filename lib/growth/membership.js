/* =========================================================
   MEMBERSHIP ENGINE

   Paid customer memberships: the business defines plans
   (price + duration + discount % + benefits + usage limits +
   applicable products/categories), customers join by paying
   (wallet or counter payment), and members get their plan's
   discount on eligible orders, services and bookings.

   A membership is active while:
     status = 'active'
     AND (expiresAt IS NULL OR expiresAt > now)

   Every redeemed benefit is written to membership_usages and
   rolled up onto customer_memberships, so each customer's
   membership is tracked completely separately - even when
   many customers share the same plan.
========================================================= */

export {
  expireStaleMemberships,
  getActiveCustomerMembership,
  listActiveCustomerMemberships,
  computeMembershipDiscount,
  computeScopedMembershipDiscount,
  applyMembershipDiscount,
  getMembershipAllowance,
  itemUsageCounts,
  coveredProducts,
  membershipPayableForOrder,
} from "./membership-discount";

export {
  drawMembershipCredit,
  recordMembershipUsage,
  reverseMembershipUsage,
} from "./membership-usage";

export {
  enrollCustomerInPlan,
  cleanupDuplicateEnrollments,
  cancelMembership,
  deleteMembership,
  collectMembershipDue,
} from "./membership-enrollment";

export {
  createSharedRun,
  topUpShare,
  getSharedRunView,
  getMembershipUsageDetail,
} from "./membership-shared-runs";
