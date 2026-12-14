"use client";

import StoreSlugLink from "@/components/ui/store-slug-link";
import { Pill } from "./pills";

const REFERRAL_STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  qualified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
};

/**
 * A titled list of the merchants one account brought in. Reused for the
 * partner's own referrals and for each team member's, so the admin
 * reads the same shape wherever they look.
 */
export function ReferralGroup({ title, referrals, nested = false }) {
  if (!referrals?.length) {
    if (nested) return null;

    return (
      <div className="px-4 py-3">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
          {title}
        </div>

        <div className="mt-2 text-sm text-slate-400">No referrals yet.</div>
      </div>
    );
  }

  return (
    <div className={nested ? "mt-2" : "px-4 py-3"}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {title} <span className="text-slate-300">({referrals.length})</span>
      </div>

      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Store</th>
              <th className="px-3 py-2">Slug</th>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Channel</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">First payment</th>
            </tr>
          </thead>

          <tbody>
            {referrals.map((referral) => (
              <tr
                key={referral.id}
                className="border-b border-slate-100 last:border-0"
              >
                <td className="px-3 py-2 font-medium text-slate-900">
                  {referral.tenantName || "Unnamed store"}
                </td>

                <td className="px-3 py-2 text-slate-500">
                  <StoreSlugLink slug={referral.tenantSlug} prefix="" />
                </td>

                <td className="px-3 py-2 font-mono text-xs text-slate-600">
                  {referral.referralCode || "-"}
                </td>

                <td className="px-3 py-2 capitalize text-slate-500">
                  {referral.channel || "-"}
                </td>

                <td className="px-3 py-2">
                  <Pill
                    status={referral.status}
                    styles={REFERRAL_STATUS_STYLES}
                  />
                </td>

                <td className="px-3 py-2 text-slate-500">
                  {referral.firstPaymentAt
                    ? new Date(referral.firstPaymentAt).toLocaleDateString(
                        "en-IN",
                      )
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
