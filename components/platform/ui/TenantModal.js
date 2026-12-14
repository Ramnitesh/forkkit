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
import StoreSlugLink from "@/components/ui/store-slug-link";
import IndustryPicker, {
  IndustrySetupFields,
} from "@/components/ui/industry-picker";
import { getTemplateLabel } from "@/lib/storefront/templates";
import {
  CUSTOM_INDUSTRY_SLUG,
  getBusinessTypeLabel,
  getIndustryLabel,
  getIndustrySetup,
  getIndustryTemplate,
} from "@/lib/business/industry-setup";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "features", label: "Features" },
  { key: "access", label: "Access" },
  { key: "activity", label: "Activity" },
];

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

function EditField({ label, value, onChange, placeholder }) {
  return (
    <label className="block">
      <span className="text-xs text-slate-500">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500"
      />
    </label>
  );
}

/* Are the answers of the pending industry different from the saved ones? */
function setupDiffers(currentSetup, nextSetup, industry) {
  const fields = getIndustrySetup(industry)?.fields || [];

  return fields.some((field) => {
    const next = nextSetup?.[field.key];
    const current = currentSetup?.[field.key];

    if (field.type === "checkbox") {
      return Boolean(next) !== Boolean(current);
    }

    return String(next ?? "") !== String(current ?? "");
  });
}

export default function TenantModal({ tenantId, onClose }) {
  const [data, setData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* The business type the admin is editing towards. */
  const [pending, setPending] = useState({ industry: null, setup: {} });

  const [changeOpen, setChangeOpen] = useState(false);
  const [replaceCatalog, setReplaceCatalog] = useState(false);
  const [destructiveConfirmOpen, setDestructiveConfirmOpen] = useState(false);
  const [changingType, setChangingType] = useState(false);
  const [changeMessage, setChangeMessage] = useState("");
  const [changeError, setChangeError] = useState("");
  const [tab, setTab] = useState("overview");

  const [editingContact, setEditingContact] = useState(false);
  const [contactDraft, setContactDraft] = useState({ phone: "", whatsappNumber: "", email: "", address: "" });
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState("");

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
      setContactDraft({
        phone: result?.tenant?.phone || "",
        whatsappNumber: result?.tenant?.whatsappNumber || result?.tenant?.whatsapp || "",
        email: result?.tenant?.email || "",
        address: result?.tenant?.address || "",
      });

      /* Start the editor from the store's current business type. */
      setPending({
        industry: result?.tenant?.industry || null,
        setup: { ...(result?.tenant?.industrySetup || {}) },
      });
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

  const currentIndustry = data?.tenant?.industry || null;

  const currentSetup = data?.tenant?.industrySetup || {};

  const currentLabel = getBusinessTypeLabel(
    currentIndustry,
    currentSetup,
    getTemplateLabel(data?.tenant?.template),
  );

  const pendingTemplate = pending.industry
    ? getIndustryTemplate(pending.industry)
    : "";

  const pendingLabel = pending.industry
    ? getBusinessTypeLabel(
        pending.industry,
        pending.setup,
        getTemplateLabel(pendingTemplate),
      )
    : "";

  const customTypeMissing =
    pending.industry === CUSTOM_INDUSTRY_SLUG &&
    String(pending.setup?.businessType || "").trim().length < 2;

  const hasChanges =
    Boolean(pending.industry) &&
    !customTypeMissing &&
    (pending.industry !== currentIndustry ||
      setupDiffers(currentSetup, pending.setup, pending.industry));

  const submitTypeChange = async (shouldReplace) => {
    try {
      setChangingType(true);
      setChangeError("");
      setChangeMessage("");

      const result = await platformApi("", {
        method: "PUT",
        path: `/api/platform/tenants/${tenantId}/type`,
        body: {
          industry: pending.industry,
          setup: pending.setup,
          replaceCatalog: shouldReplace,
        },
      });

      setData((current) => ({ ...current, tenant: result.tenant }));

      setPending({
        industry: result.tenant.industry || null,
        setup: { ...(result.tenant.industrySetup || {}) },
      });

      setChangeOpen(false);
      setDestructiveConfirmOpen(false);
      setChangeMessage(
        shouldReplace
          ? `Business type changed to ${pendingLabel}. Default catalog created.`
          : `Business type changed to ${pendingLabel}. Existing catalog preserved.`,
      );
    } catch (err) {
      setChangeError(err?.message || "Unable to change business type.");
    } finally {
      setChangingType(false);
    }
  };

  async function saveContact() {
    try {
      setSavingContact(true);
      setContactError("");
      const result = await platformApi("update-tenant", {
        method: "PUT",
        body: {
          tenantId,
          phone: contactDraft.phone,
          whatsappNumber: contactDraft.whatsappNumber,
          email: contactDraft.email,
          address: contactDraft.address,
        },
      });
      setData((current) => ({ ...current, tenant: result.tenant || { ...(current?.tenant || {}), ...contactDraft } }));
      setEditingContact(false);
      await loadTenant();
    } catch (err) {
      setContactError(err?.message || "Unable to update contact details.");
    } finally {
      setSavingContact(false);
    }
  }

  return (
    <>
      <Modal
        onClose={onClose}
        title={data?.tenant?.name || (loading ? "Store Details" : "Unnamed Store")}
        description={
          data?.tenant?.slug ? (
            <StoreSlugLink slug={data.tenant.slug} />
          ) : (
            "Store details and settings."
          )
        }
        headerRight={
          data?.tenant ? (
            <div className="flex flex-col items-end gap-2">
              {data.tenant.status === "suspended" && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-red-50 text-red-700 font-medium">
                  Access suspended
                </span>
              )}

              <StatusBadge status={data.tenant.status || "active"} />
            </div>
          ) : null
        }
        footer={
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border text-sm font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
          >
            Close
          </button>
        }
      >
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
              className="mt-4 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm"
            >
              Try Again
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-1 mb-6 border-b border-slate-200">
              {TABS.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setTab(entry.key)}
                  className={`-mb-px px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${ tab === entry.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-700" }`}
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

            {tab === "activity" && <TenantActivityFeed tenantId={tenantId} />}

            {tab === "overview" && (
              <>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">Store contact</h3>
                    <p className="text-xs text-slate-500 mt-1">Admin can correct business mobile numbers and contact details.</p>
                  </div>
                  {!editingContact ? (
                    <button type="button" onClick={() => { setContactError(""); setEditingContact(true); }} className="px-3 py-2 rounded-lg border text-sm font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80">
                      Edit contact
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => { setEditingContact(false); setContactError(""); loadTenant(); }} className="px-3 py-2 rounded-lg border text-sm bg-white" disabled={savingContact}>Cancel</button>
                      <button type="button" onClick={saveContact} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-50" disabled={savingContact}>{savingContact ? "Saving..." : "Save"}</button>
                    </div>
                  )}
                </div>
                {contactError && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{contactError}</div>}

                <div className="grid sm:grid-cols-2 gap-4">
                  {editingContact ? (
                    <>
                      <EditField label="Business phone / mobile" value={contactDraft.phone} onChange={(v) => setContactDraft((s) => ({ ...s, phone: v }))} placeholder="Business mobile number" />
                      <EditField label="WhatsApp number" value={contactDraft.whatsappNumber} onChange={(v) => setContactDraft((s) => ({ ...s, whatsappNumber: v }))} placeholder="WhatsApp number" />
                      <EditField label="Business email" value={contactDraft.email} onChange={(v) => setContactDraft((s) => ({ ...s, email: v }))} placeholder="Email" />
                      <EditField label="Address" value={contactDraft.address} onChange={(v) => setContactDraft((s) => ({ ...s, address: v }))} placeholder="Address" />
                    </>
                  ) : (
                    <>
                      <Info label="WhatsApp Number" value={data?.tenant?.whatsappNumber || data?.tenant?.whatsapp} />
                      <Info label="Business Phone" value={data?.tenant?.phone || data?.tenant?.phoneNumber} />
                      <Info label="Business Email" value={data?.tenant?.email} />
                      <Info label="Address" value={data?.tenant?.address} />
                    </>
                  )}

                  <Info
                    label="Industry"
                    value={getIndustryLabel(
                      currentIndustry,
                      getTemplateLabel(data?.tenant?.template),
                    )}
                  />

                  <Info label="Business Type" value={currentLabel} />

                  <Info
                    label="Storefront Layout"
                    value={getTemplateLabel(data?.tenant?.template)}
                  />

                  <Info label="Owner Name" value={data?.tenant?.ownerName} />

                  <Info
                    label="Store Slug"
                    value={
                      data?.tenant?.slug ? (
                        <StoreSlugLink slug={data.tenant.slug} />
                      ) : (
                        "-"
                      )
                    }
                  />

                  <Info
                    label="Active Paid Features"
                    value={
                      data?.featureActivations
                        ?.filter((activation) => activation.status === "active")
                        .map(
                          (activation) =>
                            activation.featureLabel || activation.featureKey,
                        )
                        .join(", ") || "None"
                    }
                  />
                </div>

                <div className="mt-7 rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-slate-900">
                    Change Business Type
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Current Industry:{" "}
                    {getIndustryLabel(
                      currentIndustry,
                      getTemplateLabel(data?.tenant?.template),
                    )}
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    Current Business Type: {currentLabel}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Pick the same business type the customer chose at signup -
                    the industry decides the storefront layout, the theme and
                    the questions below.
                  </p>

                  <IndustryPicker
                    value={pending}
                    onChange={(next) =>
                      setPending({
                        industry: next.industry || null,
                        setup: next.setup || {},
                      })
                    }
                    showIntro={false}
                    className="mt-4"
                  />

                  <IndustrySetupFields
                    industry={pending.industry}
                    setup={pending.setup}
                    onChange={(setup) =>
                      setPending((current) => ({ ...current, setup }))
                    }
                    className="mt-4"
                  />

                  {pending.industry && (
                    <p className="mt-3 text-xs text-slate-500">
                      New storefront layout:{" "}
                      <span className="font-medium text-slate-700">
                        {getTemplateLabel(pendingTemplate)}
                      </span>
                    </p>
                  )}

                  {customTypeMissing && (
                    <p className="mt-3 text-sm font-medium text-red-600">
                      Please enter a business type.
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={changingType || !hasChanges}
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

                    {pending.industry &&
                      pending.industry !== currentIndustry && (
                        <span className="text-xs text-slate-500">
                          {currentLabel} → {pendingLabel}
                        </span>
                      )}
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
                  <h3 className="font-semibold text-slate-900 mb-3">
                    Store Users
                  </h3>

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
                            <div className="text-xs text-slate-400">
                              {user.phone}
                            </div>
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
                    Feature Activation History
                  </h3>

                  <div className="space-y-2">
                    {(data?.featureActivations || []).map((activation) => (
                      <div
                        key={activation.id}
                        className="border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="font-medium text-slate-900">
                            {activation.featureLabel || activation.featureKey}
                          </div>

                          <div className="text-xs text-slate-400 mt-1">
                            {activation.featureKey}
                          </div>

                          {activation.expiresAt && (
                            <div className="text-xs text-slate-400 mt-1">
                              Expires:{" "}
                              {new Date(
                                activation.expiresAt,
                              ).toLocaleDateString("en-IN")}
                            </div>
                          )}
                        </div>

                        <StatusBadge status={activation.status} />
                      </div>
                    ))}

                    {!data?.featureActivations?.length && (
                      <div className="text-sm text-slate-400">
                        No feature activation history.
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </Modal>

      {/*
       * The confirmation dialogs live outside the modal on purpose: the
       * modal animates with a transform, which turns it into the containing
       * block for `position: fixed` children.
       */}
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
              {currentLabel} → {pendingLabel}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Storefront layout: {getTemplateLabel(pendingTemplate)}
            </p>
            <p className="mt-4 text-sm text-slate-600">
              Changing the business type updates the storefront layout, theme
              and the industry questions. Existing data will not be deleted
              automatically.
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
                    Delete current categories/products and create the default
                    catalog.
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
  );
}
