"use client";

import { useCallback, useEffect, useState } from "react";

import Modal from "./Modal";
import StatusBadge from "./StatusBadge";
import RoleBadge from "./RoleBadge";
import { platformApi } from "./platformApi";

function Info({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <div className="text-xs text-slate-400">{label}</div>

      <div className="text-sm font-medium mt-1 break-words text-slate-900">
        {value || "-"}
      </div>
    </div>
  );
}

export default function TenantModal({ tenantId, onClose }) {
  const [data, setData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTenant = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const result = await platformApi("tenant", {
        query: {
          tenantId,
        },
      });

      setData(result);
    } catch (err) {
      console.error("Tenant details error:", err);

      setError(err?.message || "Unable to load store.");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadTenant();
  }, [loadTenant]);

  return (
    <Modal onClose={onClose}>
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">
          Loading store...
        </div>
      ) : error ? (
        <div className="py-12 text-center">
          <div className="text-sm text-red-600">{error}</div>

          <button
            type="button"
            onClick={loadTenant}
            className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm"
          >
            Try Again
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {data?.tenant?.name || "Unnamed Store"}
              </h2>

              <p className="text-sm text-slate-500 mt-1">
                /{data?.tenant?.slug || "-"}
              </p>
            </div>

            <StatusBadge status={data?.subscriptions?.[0]?.status} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Info label="Business Email" value={data?.tenant?.email} />

            <Info
              label="WhatsApp Number"
              value={data?.tenant?.whatsappNumber || data?.tenant?.whatsapp}
            />

            <Info
              label="Business Phone"
              value={data?.tenant?.phone || data?.tenant?.phoneNumber}
            />

            <Info label="Address" value={data?.tenant?.address} />

            <Info label="Template" value={data?.tenant?.template} />

            <Info label="Owner Name" value={data?.tenant?.ownerName} />

            <Info
              label="Store Slug"
              value={data?.tenant?.slug ? `/${data.tenant.slug}` : "-"}
            />

            <Info
              label="Subscription Plan"
              value={data?.tenant?.planName || data?.tenant?.subscriptionPlan}
            />
          </div>

          <div className="mt-7">
            <h3 className="font-semibold text-slate-900 mb-3">Store Users</h3>

            <div className="border border-slate-200 rounded-xl divide-y">
              {(data?.users || []).map((user) => (
                <div
                  key={user.id}
                  className="px-4 py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-slate-900">
                      {user.name || user.ownerName || "Unnamed"}
                    </div>

                    <div className="text-xs text-slate-400 truncate">
                      {user.email || "-"}
                    </div>

                    {user.phone && (
                      <div className="text-xs text-slate-400">{user.phone}</div>
                    )}
                  </div>

                  <RoleBadge role={user.role} />
                </div>
              ))}

              {!data?.users?.length && (
                <div className="p-5 text-sm text-slate-400">
                  No users found.
                </div>
              )}
            </div>
          </div>

          <div className="mt-7">
            <h3 className="font-semibold text-slate-900 mb-3">
              Subscription History
            </h3>

            <div className="space-y-2">
              {(data?.subscriptions || []).map((subscription) => (
                <div
                  key={subscription.id}
                  className="border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-medium text-slate-900">
                      {subscription.planName || "Unknown Plan"}
                    </div>

                    <div className="text-xs text-slate-400 mt-1">
                      {subscription.planSlug || "-"}
                    </div>

                    {subscription.expiresAt && (
                      <div className="text-xs text-slate-400 mt-1">
                        Expires:{" "}
                        {new Date(subscription.expiresAt).toLocaleDateString(
                          "en-IN",
                        )}
                      </div>
                    )}
                  </div>

                  <StatusBadge status={subscription.status} />
                </div>
              ))}

              {!data?.subscriptions?.length && (
                <div className="text-sm text-slate-400">
                  No subscription history.
                </div>
              )}
            </div>
          </div>

          <div className="mt-7 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
