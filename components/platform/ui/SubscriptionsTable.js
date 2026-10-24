"use client";

import EmptyState from "./EmptyState";
import StatusBadge from "./StatusBadge";
import StoreSlugLink from "@/components/ui/store-slug-link";

export default function SubscriptionsTable({ subscriptions, onChange }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left px-5 py-4 font-semibold">Store</th>

              <th className="text-left px-5 py-4 font-semibold">Plan</th>

              <th className="text-left px-5 py-4 font-semibold">Amount</th>

              <th className="text-left px-5 py-4 font-semibold">Status</th>

              <th className="text-left px-5 py-4 font-semibold">Expiry</th>

              <th className="text-right px-5 py-4 font-semibold">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {subscriptions.map((subscription) => (
              <tr key={subscription.id} className="hover:bg-slate-50">
                <td className="px-5 py-4">
                  <div className="font-medium text-slate-900">
                    {subscription.tenantName || "Unknown Store"}
                  </div>

                  <div className="text-xs text-slate-400 mt-1">
                    <StoreSlugLink slug={subscription.tenantSlug} />
                  </div>
                </td>

                <td className="px-5 py-4">{subscription.planName || "-"}</td>

                <td className="px-5 py-4">
                  ₹{Number(subscription.amount || 0).toLocaleString("en-IN")}
                </td>

                <td className="px-5 py-4">
                  <StatusBadge status={subscription.status} />
                </td>

                <td className="px-5 py-4">
                  {subscription.expiresAt
                    ? new Date(subscription.expiresAt).toLocaleDateString(
                        "en-IN",
                      )
                    : "No expiry"}
                </td>

                <td className="px-5 py-4 text-right">
                  <button
                    type="button"
                    onClick={() => onChange(subscription)}
                    className="px-3 py-2 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-sm font-medium"
                  >
                    Change
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!subscriptions.length && <EmptyState text="No subscriptions found." />}
    </div>
  );
}
