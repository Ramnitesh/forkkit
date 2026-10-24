"use client";

import { useCallback, useEffect, useState } from "react";

import { partnerApi } from "@/components/partner/partnerApi";
import StoreSlugLink from "@/components/ui/store-slug-link";

const STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  qualified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
};

const STATUS_LABELS = {
  pending: "Awaiting payment",
  qualified: "Paying customer",
  rejected: "Rejected",
};

export default function PartnerReferralsPage() {
  const [referrals, setReferrals] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await partnerApi("referrals");

      setReferrals(data.referrals || []);
    } catch (err) {
      setError(err?.message || "Unable to load referrals.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900">My Referrals</h1>
          <p className="text-sm text-slate-500">
            Merchants attributed to your link or your team&apos;s links.
          </p>
        </div>
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">My Referrals</h1>

        <p className="text-sm text-slate-500">
          Merchants attributed to your link or your team&apos;s links.
        </p>
      </div>

      {!referrals ? (
        <div className="text-sm text-slate-500">Loading…</div>
      ) : referrals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No merchants yet. Share your referral link to get started.
        </div>
      ) : (
        <>
          {/* MOBILE CARDS */}
          <div className="space-y-3 sm:hidden">
            {referrals.map((referral) => (
              <div
                key={referral.id}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">
                      {referral.tenantName || "Unnamed store"}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      <StoreSlugLink slug={referral.tenantSlug} prefix="" fallback={null} />
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                      STATUS_STYLES[referral.status] || "bg-slate-50 text-slate-600 ring-slate-200"
                    }`}
                  >
                    {STATUS_LABELS[referral.status] || referral.status}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-slate-400">Referred by</div>
                    <div className="text-slate-700">{referral.accountName || "-"}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Code</div>
                    <div className="font-mono text-slate-600">
                      {referral.referralCode || "-"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">First payment</div>
                    <div className="text-slate-700">
                      {referral.firstPaymentAt
                        ? new Date(referral.firstPaymentAt).toLocaleDateString("en-IN")
                        : "-"}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Merchant</th>
                  <th className="px-4 py-3">Referred by</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">First payment</th>
                </tr>
              </thead>

              <tbody>
                {referrals.map((referral) => (
                  <tr key={referral.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {referral.tenantName || "Unnamed store"}
                      </div>

                      <div className="text-xs text-slate-400">
                        <StoreSlugLink slug={referral.tenantSlug} prefix="" fallback={null} />
                      </div>
                    </td>

                    <td className="px-4 py-3 text-slate-600">
                      {referral.accountName || "-"}
                      {referral.accountType ? (
                        <span className="ml-1 text-xs capitalize text-slate-400">
                          ({referral.accountType.replace("_", " ")})
                        </span>
                      ) : null}
                    </td>

                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {referral.referralCode || "-"}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                          STATUS_STYLES[referral.status] || "bg-slate-50 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {STATUS_LABELS[referral.status] || referral.status}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-slate-500">
                      {referral.firstPaymentAt
                        ? new Date(referral.firstPaymentAt).toLocaleDateString("en-IN")
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
