"use client";

import {
  Users,
  Trash2,
  ShieldCheck,
  Plus,
  Building2,
  Briefcase,
  Pencil,
  Check,
  Eye,
  ShoppingBag,
  Palette,
  UserRound,
  ReceiptText,
  Wallet,
  Crown,
  Boxes,
  Gift,
  Download,
} from "lucide-react";
import { actionsFor } from "@/lib/auth/permissions";
import { GRANTABLE } from "@/components/business/team/constants";
import { hasGrant } from "@/components/business/team/helpers";
import { availablePermissions } from "@/lib/auth/permission-features";
import { isAccommodationBusiness } from "@/lib/bookings/accommodation";
import { useTenantStore } from "@/lib/business/tenant-store";

const PERMISSION_ICONS = {
  orders: ShoppingBag,
  products: Palette,
  customers: UserRound,
  invoices: ReceiptText,
  wallet: Wallet,
  membership: Crown,
  staff: Users,
  outlets: Building2,
  inventory: Boxes,
  resources: Briefcase,
  coupons: Gift,
};

export default function PermissionMatrix({ perms, onToggle, compact = false }) {
  const actionConfig = {
    read: {
      label: "View",
      description: "View and access",
      icon: Eye,
    },
    create: {
      label: "Add",
      description: "Create new",
      icon: Plus,
    },
    edit: {
      label: "Edit",
      description: "Modify existing",
      icon: Pencil,
    },
    delete: {
      label: "Delete",
      description: "Remove records",
      icon: Trash2,
    },
    export: {
      label: "Export",
      description: "Download the sales register and GST reports",
      icon: Download,
    },
  };

  /* Only the features this business has switched on can be given to a team member. */
  const tenant = useTenantStore((state) => state.tenant);
  const features = availablePermissions(GRANTABLE, tenant?.enabledModules, {
    isAccommodation: isAccommodationBusiness(tenant),
  });
  const grantedCount = features.filter((mod) => hasGrant(perms, mod.key, "read")).length;

  /* Feature icon component (from permissions catalog) */
  const FeatureIcon = PERMISSION_ICONS;

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {/* Matrix heading */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/50 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground sm:text-sm">
              Feature permissions
            </p>
            <p className="hidden text-[10px] text-muted-foreground sm:block">
              Choose what this team member can view, add, edit, and delete.
            </p>
          </div>
        </div>

        <span className="shrink-0 whitespace-nowrap rounded-full border border-border bg-card px-2 py-1 text-[9px] font-semibold text-muted-foreground sm:text-[10px]">
          {grantedCount} of {features.length} enabled
        </span>
      </div>

      {/* Feature rows */}
      <div className="divide-y divide-border">
        {features.map((mod) => (
          <div
            key={mod.key}
            className="flex min-w-0 items-center gap-2 px-2.5 py-2.5 transition-colors hover:bg-muted/20 sm:gap-3 sm:px-4 sm:py-3"
          >
            {/* Feature information */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              {(() => {
                const Icon = PERMISSION_ICONS[mod.key];
                return Icon ? (
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                ) : null;
              })()}
              <p
                className="min-w-0 flex-1 truncate text-[11px] font-semibold text-foreground sm:text-xs"
                title={mod.label}
              >
                {mod.label}
              </p>

              <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground">
                {
                  actionsFor(mod.key).filter((action) =>
                    hasGrant(perms, mod.key, action),
                  ).length
                }
                /{actionsFor(mod.key).length}
              </span>
            </div>

            {/* Four compact horizontal permission buttons */}
            <div
              className={`grid w-[176px] shrink-0 gap-1 sm:w-[240px] sm:gap-1.5 ${
                actionsFor(mod.key).length > 4 ? "grid-cols-5" : "grid-cols-4"
              }`}
            >
              {actionsFor(mod.key).map((action) => {
                const checked = hasGrant(perms, mod.key, action);
                const config = actionConfig[action];
                const Icon = config?.icon || Check;
                const isDelete = action === "delete";

                return (
                  <button
                    key={action}
                    type="button"
                    aria-label={`${config?.label || action} ${mod.label}`}
                    aria-pressed={checked}
                    title={`${mod.label}: ${config?.description || action}`}
                    onClick={() => onToggle(mod.key, action)}
                    className={`
                      flex h-8 min-w-0 items-center justify-center gap-0.5
                      rounded-md border px-0.5 text-[9px] font-semibold
                      transition-all duration-150
                      focus-visible:outline-none focus-visible:ring-2
                      focus-visible:ring-primary focus-visible:ring-offset-1
                      active:scale-95
                      sm:h-9 sm:gap-1 sm:px-1.5 sm:text-[10px]
                      ${
                        checked
                          ? isDelete
                            ? "border-danger/30 bg-danger-surface text-danger-foreground"
                            : "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                      }
                    `}
                  >
                    {checked ? (
                      <Check className="h-3 w-3 shrink-0" strokeWidth={3} />
                    ) : (
                      <Icon className="h-3 w-3 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Permission legend */}
      <div className="border-t border-border bg-muted/30 px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {Object.entries(actionConfig)
            .filter(([action]) => features.some((mod) => actionsFor(mod.key).includes(action)))
            .map(([action, config]) => {
            const Icon = config.icon;

            return (
              <div key={action} className="flex items-center gap-1 whitespace-nowrap">
                <Icon className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="text-[9px] text-muted-foreground sm:text-[10px]">
                  {config.label}
                  {action === "export" && " (Invoices only)"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
