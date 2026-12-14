"use client";

import ErrorAlert from "@/components/common/error-alert";
import FormField from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCallback, useEffect, useState } from "react";

import Modal from "@/components/ui/modal";
import StatusBadge, { statusTone } from "@/components/common/status-badge";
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
    <div className="rounded-xl bg-muted p-4">
      <div className="text-xs text-muted-foreground">{label}</div>

      <div className="text-sm font-medium mt-1 break-words text-foreground">
        {value || "-"}
      </div>
    </div>
  );
}

function EditField({ label, value, onChange, placeholder }) {
  const id = `store-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <FormField label={label} htmlFor={id}>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </FormField>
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
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-danger-surface text-danger font-medium">
                  Access suspended
                </span>
              )}

              <StatusBadge tone={statusTone(data.tenant.status || "active")} className="capitalize">{data.tenant.status || "active"}</StatusBadge>
            </div>
          ) : null
        }
        footer={
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        }
      >
        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading store...
          </div>
        ) : error ? (
          <div className="py-12 text-center">
            <div className="text-sm text-danger">{error}</div>

            <Button type="button" className="mt-4" onClick={loadTenant}>
              Try Again
            </Button>
          </div>
        ) : (
          <>
            <Tabs value={tab} onValueChange={setTab} className="mb-6">
              <TabsList>
                {TABS.map((entry) => (
                  <TabsTrigger key={entry.key} value={entry.key}>
                    {entry.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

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
                    <h3 className="font-semibold text-foreground">Store contact</h3>
                    <p className="text-xs text-muted-foreground mt-1">Admin can correct business mobile numbers and contact details.</p>
                  </div>
                  {!editingContact ? (
                    <Button type="button" variant="secondary" size="sm" onClick={() => { setContactError(""); setEditingContact(true); }}>
                      Edit contact
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button type="button" variant="secondary" size="sm" onClick={() => { setEditingContact(false); setContactError(""); loadTenant(); }} disabled={savingContact}>Cancel</Button>
                      <Button type="button" size="sm" onClick={saveContact} disabled={savingContact}>{savingContact ? "Saving..." : "Save"}</Button>
                    </div>
                  )}
                </div>
                <ErrorAlert>{contactError}</ErrorAlert>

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

                <div className="mt-7 rounded-xl border border-border p-4">
                  <h3 className="font-semibold text-foreground">
                    Change Business Type
                  </h3>

                  <p className="mt-2 text-sm text-muted-foreground">
                    Current Industry:{" "}
                    {getIndustryLabel(
                      currentIndustry,
                      getTemplateLabel(data?.tenant?.template),
                    )}
                  </p>

                  <p className="mt-1 text-sm text-muted-foreground">
                    Current Business Type: {currentLabel}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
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
                    <p className="mt-3 text-xs text-muted-foreground">
                      New storefront layout:{" "}
                      <span className="font-medium text-foreground">
                        {getTemplateLabel(pendingTemplate)}
                      </span>
                    </p>
                  )}

                  {customTypeMissing && (
                    <p className="mt-3 text-sm font-medium text-danger">
                      Please enter a business type.
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      disabled={changingType || !hasChanges}
                      onClick={() => {
                        setChangeError("");
                        setChangeMessage("");
                        setReplaceCatalog(false);
                        setChangeOpen(true);
                      }}
                    >
                      Change Business Type
                    </Button>

                    {pending.industry &&
                      pending.industry !== currentIndustry && (
                        <span className="text-xs text-muted-foreground">
                          {currentLabel} → {pendingLabel}
                        </span>
                      )}
                  </div>

                  {changeMessage && (
                    <p className="mt-3 text-sm font-medium text-success">
                      ✓ {changeMessage}
                    </p>
                  )}

                  {changeError && (
                    <p className="mt-3 text-sm font-medium text-danger">
                      {changeError}
                    </p>
                  )}
                </div>

                <div className="mt-7">
                  <h3 className="font-semibold text-foreground mb-3">
                    Store Users
                  </h3>

                  <div className="border border-border rounded-xl divide-y">
                    {(data?.users || []).map((user) => (
                      <div
                        key={user.id}
                        className="px-4 py-3 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-sm text-foreground">
                            {user.name || user.ownerName || "Unnamed"}
                          </div>

                          <div className="text-xs text-muted-foreground truncate">
                            {user.email || "-"}
                          </div>

                          {user.phone && (
                            <div className="text-xs text-muted-foreground">
                              {user.phone}
                            </div>
                          )}
                        </div>

                        <RoleBadge role={user.role} />
                      </div>
                    ))}

                    {!data?.users?.length && (
                      <div className="p-5 text-sm text-muted-foreground">
                        No users found.
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-7">
                  <h3 className="font-semibold text-foreground mb-3">
                    Feature Activation History
                  </h3>

                  <div className="space-y-2">
                    {(data?.featureActivations || []).map((activation) => (
                      <div
                        key={activation.id}
                        className="border border-border rounded-xl p-4 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="font-medium text-foreground">
                            {activation.featureLabel || activation.featureKey}
                          </div>

                          <div className="text-xs text-muted-foreground mt-1">
                            {activation.featureKey}
                          </div>

                          {activation.expiresAt && (
                            <div className="text-xs text-muted-foreground mt-1">
                              Expires:{" "}
                              {new Date(
                                activation.expiresAt,
                              ).toLocaleDateString("en-IN")}
                            </div>
                          )}
                        </div>

                        <StatusBadge tone={statusTone(activation.status)} className="capitalize">{activation.status}</StatusBadge>
                      </div>
                    ))}

                    {!data?.featureActivations?.length && (
                      <div className="text-sm text-muted-foreground">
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
        <Modal
          maxWidth="max-w-md"
          title="Change Business Type"
          description={`${currentLabel} → ${pendingLabel}`}
          onClose={() => setChangeOpen(false)}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setChangeOpen(false)}>
                Cancel
              </Button>
              <Button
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
              >
                Continue
              </Button>
            </>
          }
        >
            <p className="text-xs text-muted-foreground">
              Storefront layout: {getTemplateLabel(pendingTemplate)}
            </p>
            <p className="mt-4 text-sm text-muted-foreground">
              Changing the business type updates the storefront layout, theme
              and the industry questions. Existing data will not be deleted
              automatically.
            </p>

            <div className="mt-5 space-y-3">
              <label className="flex cursor-pointer gap-3 rounded-lg border border-border p-3">
                <input
                  type="radio"
                  checked={!replaceCatalog}
                  onChange={() => setReplaceCatalog(false)}
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    Change type only
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Keep existing categories and products.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer gap-3 rounded-lg border border-danger/20 bg-danger-surface p-3">
                <input
                  type="radio"
                  checked={replaceCatalog}
                  onChange={() => setReplaceCatalog(true)}
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    Change type and replace catalog
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Delete current categories/products and create the default
                    catalog.
                  </span>
                </span>
              </label>
            </div>

        </Modal>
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
