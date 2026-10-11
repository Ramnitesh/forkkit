"use client";

import { useCallback, useEffect, useState } from "react";

import Modal from "./Modal";
import StatusBadge from "./StatusBadge";
import RoleBadge from "./RoleBadge";
import TenantAccessPanel from "./TenantAccessPanel";
import TenantFeatureGrid from "./TenantFeatureGrid";
import TenantActivityFeed from "./TenantActivityFeed";
import { platformApi } from "./platformApi";
import ConfirmDialog from "@/components/ui/confirm-dialog";

const BUSINESS_TYPES = [
  ["restaurant", "Restaurant"],
  ["cafe", "Café"],
  ["bakery", "Bakery"],
  ["salon", "Salon"],
  ["spa", "Spa"],
  ["tiffin", "Tiffin"],
  ["cloud_kitchen", "Cloud Kitchen"],
  ["fresh_market", "Fresh Market"],
];

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "features", label: "Features" },
  { key: "access", label: "Access" },
  { key: "activity", label: "Activity" },
];

function businessTypeLabel(template) {
  return BUSINESS_TYPES.find(([value]) => value === template)?.[1] || template;
}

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
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [changeOpen, setChangeOpen] = useState(false);
  const [replaceCatalog, setReplaceCatalog] = useState(false);
  const [destructiveConfirmOpen, setDestructiveConfirmOpen] = useState(false);
  const [changingType, setChangingType] = useState(false);
  const [changeMessage, setChangeMessage] = useState("");
  const [changeError, setChangeError] = useState("");
  const [tab, setTab] = useState("overview");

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
      setSelectedTemplate(result?.tenant?.template || "");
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

  const submitTypeChange = async (shouldReplace) => {
    try {
      setChangingType(true);
      setChangeError("");
      setChangeMessage("");

      const result = await platformApi("", {
        method: "PUT",
        path: `/api/platform/tenants/${tenantId}/type`,
        body: {
          template: selectedTemplate,
          replaceCatalog: shouldReplace,
        },
      });

      setData((current) => ({ ...current, tenant: result.tenant }));
      setSelectedTemplate(result.tenant.template);
      setChangeOpen(false);
      setDestructiveConfirmOpen(false);
      setChangeMessage(
        shouldReplace
          ? `Business type changed to ${businessTypeLabel(result.tenant.template)}. Default catalog created.`
          : `Business type changed to ${businessTypeLabel(result.tenant.template)}. Existing catalog preserved.`,
      );
    } catch (err) {
      setChangeError(err?.message || "Unable to change business type.");
    } finally {
      setChangingType(false);
    }
  };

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
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-slate-900">
                {data?.tenant?.name || "Unnamed Store"}
              </h2>

              <p className="text-sm text-slate-500 mt-1">
                /{data?.tenant?.slug || "-"}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2">
              {data?.tenant?.status === "suspended" && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-red-50 text-red-700 font-medium">
                  Access suspended
                </span>
              )}

              <StatusBadge status={data?.subscriptions?.[0]?.status} />
            </div>
          </div>

          <div className="flex gap-1 mb-6 border-b border-slate-200">
            {TABS.map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => setTab(entry.key)}
                className={`-mb-px px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  tab === entry.key
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                {entry.label}
              </button>
            ))}
          </div>

          {tab === "features" && (
            <TenantFeatureGrid
              tenantId={tenantId}
              onChanged={() => loadTenant()}
            />
          )}

          {tab === "access" && (
            <TenantAccessPanel
              tenant={data?.tenant}
              onChanged={() => loadTenant()}
            />
          )}

          {tab === "activity" && (
            <TenantActivityFeed tenantId={tenantId} />
          )}

          {tab === "overview" && (
            <>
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

            <Info
              label="Business Type"
              value={businessTypeLabel(data?.tenant?.template)}
            />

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

          <div className="mt-7 rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-900">
              Change Business Type
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Current Type: {businessTypeLabel(data?.tenant?.template)}
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex-1 text-sm font-medium text-slate-700">
                New business type
                <select
                  value={selectedTemplate}
                  onChange={(event) => setSelectedTemplate(event.target.value)}
                  className="mt-1 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  {BUSINESS_TYPES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                disabled={
                  changingType ||
                  !selectedTemplate ||
                  selectedTemplate === data?.tenant?.template
                }
                onClick={() => {
                  setChangeError("");
                  setChangeMessage("");
                  setReplaceCatalog(false);
                  setChangeOpen(true);
                }}
                className="h-10 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Change Business Type
              </button>
            </div>

            {changeMessage && (
              <p className="mt-3 text-sm font-medium text-emerald-700">
                ✓ {changeMessage}
              </p>
            )}

            {changeError && (
              <p className="mt-3 text-sm font-medium text-red-600">
                {changeError}
              </p>
            )}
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
            </>
          )}

          <div className="mt-7 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Close
            </button>
          </div>

          {changeOpen && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
              <div
                className="absolute inset-0 bg-black/50"
                onClick={() => setChangeOpen(false)}
              />

              <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                <h3 className="text-lg font-semibold text-slate-900">
                  Change Business Type
                </h3>
                <p className="mt-2 text-sm text-slate-500">
                  {businessTypeLabel(data?.tenant?.template)} →{" "}
                  {businessTypeLabel(selectedTemplate)}
                </p>
                <p className="mt-4 text-sm text-slate-600">
                  Changing the business type can update the storefront
                  structure, categories and products. Existing data will not be
                  deleted automatically.
                </p>

                <div className="mt-5 space-y-3">
                  <label className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-3">
                    <input
                      type="radio"
                      checked={!replaceCatalog}
                      onChange={() => setReplaceCatalog(false)}
                      className="mt-1"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">
                        Change type only
                      </span>
                      <span className="block text-xs text-slate-500">
                        Keep existing categories and products.
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer gap-3 rounded-lg border border-red-200 bg-red-50/40 p-3">
                    <input
                      type="radio"
                      checked={replaceCatalog}
                      onChange={() => setReplaceCatalog(true)}
                      className="mt-1"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">
                        Change type and replace catalog
                      </span>
                      <span className="block text-xs text-slate-600">
                        Delete current categories/products and create the
                        default catalog.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setChangeOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={changingType}
                    onClick={() => {
                      if (replaceCatalog) {
                        setChangeOpen(false);
                        setDestructiveConfirmOpen(true);
                      } else {
                        submitTypeChange(false);
                      }
                    }}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Continue
                  </button>
                </div>
              </div>
            </div>
          )}

          <ConfirmDialog
            open={destructiveConfirmOpen}
            title="Replace catalog?"
            message="This will permanently remove the current categories and products from this storefront. Orders and bookings will not be deleted. Continue?"
            confirmText={changingType ? "Replacing..." : "Replace Catalog"}
            onCancel={() => setDestructiveConfirmOpen(false)}
            onConfirm={() => submitTypeChange(true)}
          />
        </>
      )}
    </Modal>
  );
}
