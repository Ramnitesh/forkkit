"use client";

import EmptyState from "@/components/common/empty-state";
import StatusBadge from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  Ban,
  CheckCircle2,
  EyeOff,
  Lock,
  Pencil,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";

import ConfirmDialog from "@/components/ui/confirm-dialog";
import { platformApi } from "./platformApi";

/**
 * The feature marketplace control panel.
 *
 * Two distinct things happen here, and the UI keeps them apart on
 * purpose:
 *
 *   Edit  - reprice / relabel. Takes effect for new activations.
 *   Status - global availability. 'disabled' is a kill switch that
 *            takes a feature away from every tenant immediately, so
 *            it is behind a confirmation that names the blast radius.
 */

const STATUS_META = {
  available: {
    label: "Available",
    icon: CheckCircle2,
    tone: "success",
  },
  hidden: {
    label: "Hidden",
    icon: EyeOff,
    tone: "warning",
  },
  disabled: {
    label: "Disabled",
    icon: Ban,
    tone: "danger",
  },
};

const STATUS_ORDER = ["available", "hidden", "disabled"];

export default function FeatureCatalogTable({ features, onEdit, onRefresh }) {
  const [updating, setUpdating] = useState(null);

  const [confirm, setConfirm] = useState({
    open: false,
    feature: null,
    nextStatus: null,
  });

  const [alert, setAlert] = useState({ open: false, title: "", message: "" });

  function closeConfirm() {
    setConfirm({ open: false, feature: null, nextStatus: null });
  }

  function closeAlert() {
    setAlert({ open: false, title: "", message: "" });
  }

  function requestStatusChange(feature, nextStatus) {
    if (nextStatus === feature.status) return;

    /* The base feature is locked on; the API would reject it anyway. */
    if (feature.isBase) {
      setAlert({
        open: true,
        title: "Base Feature",
        message: "Customer Login is included with every business and cannot be turned off.",
      });
      return;
    }

    setConfirm({ open: true, feature, nextStatus });
  }

  async function applyStatusChange() {
    const { feature, nextStatus } = confirm;

    if (!feature || !nextStatus) return;

    closeConfirm();

    try {
      setUpdating(feature.key);

      await platformApi("set-feature-availability", {
        method: "PUT",
        body: {
          featureKey: feature.key,
          status: nextStatus,
        },
      });

      await onRefresh?.();
    } catch (error) {
      console.error("Feature availability error:", error);

      setAlert({
        open: true,
        title: "Update Feature",
        message: error?.message || "Failed to update feature availability.",
      });
    } finally {
      setUpdating(null);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-lg font-bold text-foreground">Feature Catalog</h2>

        <p className="text-sm text-muted-foreground mt-1">
          Set what each feature costs per year, and control whether
          businesses can buy it.
        </p>
      </div>

      {features.length === 0 ? (
        <EmptyState icon={Sparkles} title="No features configured" description="The catalog seeds itself on first run. Refresh to load it." />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {features.map((feature) => {
            const meta = STATUS_META[feature.status] || STATUS_META.available;

            const StatusIcon = meta.icon;

            const isUpdating = updating === feature.key;

            return (
              <motion.div
                key={feature.key}
                layout
                className={`bg-card border rounded-2xl p-6 shadow-sm transition-shadow hover:shadow-lg ${ feature.status === "disabled" ? "border-danger/20 opacity-80" : "border-border" }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-bold text-lg text-foreground flex flex-wrap items-center gap-2">
                      {feature.label}

                      {feature.isBase && (
                        <span
                          title="Included with every business"
                          className="shrink-0 inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium"
                        >
                          <Lock className="h-3 w-3" />
                          Base
                        </span>
                      )}
                    </h3>

                    <div className="text-xs text-muted-foreground mt-1 font-mono">
                      {feature.key}
                    </div>
                  </div>

                  <StatusBadge tone={meta.tone}>
                    <StatusIcon className="h-3 w-3" />
                    {isUpdating ? "Saving" : meta.label}
                  </StatusBadge>
                </div>

                <div className="mt-6 flex items-baseline gap-2">
                  {feature.isBase ? (
                    <span className="text-3xl font-black text-muted-foreground">Free</span>
                  ) : (
                    <span className="text-3xl font-black text-foreground">
                      ₹{Number(feature.yearlyPrice || 0).toLocaleString("en-IN")}
                    </span>
                  )}

                  {!feature.isBase && (
                    <span className="text-sm text-muted-foreground">/ year</span>
                  )}
                </div>

                <p className="text-sm text-muted-foreground mt-4 min-h-[40px]">
                  {feature.description || "No description"}
                </p>

                <div className="mt-5 flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    {feature.activeTenants} active
                  </span>

                  {Number(feature.adminGranted) > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-primary">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {feature.adminGranted} granted by admin
                    </span>
                  )}
                </div>

                <Button type="button" variant="outline" className="mt-5 w-full" onClick={() => onEdit(feature)}>
                  <Pencil className="h-4 w-4" />
                  Edit Price &amp; Details
                </Button>

                {/*
                 * Availability. Kept as an explicit segmented control
                 * rather than a toggle so 'disabled' can never be
                 * reached by a single stray click.
                 */}
                <div className="mt-3">
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                    Availability
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {STATUS_ORDER.map((status) => {
                      const OptionIcon = STATUS_META[status].icon;

                      const isActive = feature.status === status;

                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={isUpdating || feature.isBase}
                          onClick={() => requestStatusChange(feature, status)}
                          className={`inline-flex items-center justify-center gap-1 h-9 rounded-lg text-xs font-medium border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            isActive
                              ? status === "disabled"
                                ? "border-danger/20 bg-danger-surface text-danger"
                                : status === "hidden"
                                  ? "border-warning/20 bg-warning-surface text-warning"
                                  : "border-success/20 bg-success-surface text-success"
                              : "border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          <OptionIcon className="h-3.5 w-3.5" />
                          {STATUS_META[status].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirm.open}
        title={
          confirm.nextStatus === "disabled"
            ? "Disable feature platform-wide"
            : confirm.nextStatus === "hidden"
              ? "Hide feature from marketplace"
              : "Make feature available"
        }
        message={
          confirm.nextStatus === "disabled" ? (
            <>
              <span className="font-semibold text-danger">
                {confirm.feature?.label}
              </span>{" "}
              will be switched off for{" "}
              <span className="font-semibold">
                every business on the platform
              </span>
              , including the {confirm.feature?.activeTenants} that
              currently have it active. Their data is kept, so flipping
              this back restores it for all of them instantly.
            </>
          ) : confirm.nextStatus === "hidden" ? (
            <>
              <span className="font-semibold">{confirm.feature?.label}</span>{" "}
              will no longer be purchasable. Businesses that already
              have it keep it.
            </>
          ) : (
            <>
              <span className="font-semibold">{confirm.feature?.label}</span>{" "}
              will be purchasable again.
            </>
          )
        }
        confirmText={
          confirm.nextStatus === "disabled"
            ? "Disable everywhere"
            : "Confirm"
        }
        cancelText="Cancel"
        destructive={confirm.nextStatus === "disabled"}
        onCancel={closeConfirm}
        onConfirm={applyStatusChange}
      />

      <ConfirmDialog
        open={alert.open}
        title={alert.title}
        message={alert.message}
        confirmText="OK"
        cancelText=""
        onCancel={closeAlert}
        onConfirm={closeAlert}
      />
    </div>
  );
}
