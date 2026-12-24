"use client";

import {
  CalendarClock,
  ChevronDown,
  Crown,
  HandCoins,
  MapPin,
  PencilLine,
  PersonWalking,
  Plus,
  StickyNote,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { useState } from "react";
import { inr } from "@/components/pos/shared/pos-utils";
import { CustomerVisitsDialog } from "@/components/pos/shared/dialogs/customer-visits-dialog";
import { formatSchedule } from "./cart-helpers";
import { RenameCustomerDialog, WalletTopupDialog } from "./customer-quick-edit";

const untilDate = (value) =>
  value
    ? `till ${new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
    : "no expiry";

/* The customer on this bill, or the button to add one. */
export default function CustomerCard({
  customer,
  walletInfo,
  posAddress,
  posSchedule,
  posNotes,
  hasCustomerDetails,
  detailsExpanded,
  setDetailsExpanded,
  memberships = [],
  walletFeatureEnabled = true,
  membershipFeatureEnabled = true,
  onPickCustomer,
  onClearCustomer,
  onCustomerChanged,
  controlsDisabled,
}) {
  /* Only what the customer actually has; the expand button shows only if there is any. */
  const hasAccountInfo = Boolean(
    customer?.id &&
      ((walletFeatureEnabled && Number(walletInfo?.balance) > 0) ||
        (membershipFeatureEnabled && memberships.length > 0) ||
        Number(customer.outstandingAmount) > 0),
  );
  /* A saved customer can always be topped up, even with an empty wallet. */
  const canTopUp = Boolean(customer?.id && walletFeatureEnabled && onCustomerChanged);
  const canExpand = hasCustomerDetails || hasAccountInfo || canTopUp;
  const [visitsOpen, setVisitsOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const hasVisits = Boolean(customer?.id && Number(customer.visitsCount) > 0);

  return (
    customer ? (
      <div className="relative rounded-xl border border-primary/15 bg-primary/5 px-3 py-2 transition-all">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:shrink-0">
            <button
              type="button"
              onClick={() => {
                setDetailsExpanded(false);
                onClearCustomer();
              }}
              disabled={controlsDisabled}
              className="absolute -left-2.5 -top-2.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition hover:border-destructive/40 hover:bg-destructive hover:text-destructive-foreground active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Remove customer"
              title="Remove customer"
            >
              <X className="h-3 w-3" />
            </button>

            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold tracking-wide text-primary-foreground">
              {(customer.name || customer.phone || "C")
                .slice(0, 2)
                .toUpperCase()}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-semibold leading-tight text-foreground">
                  {customer.name || "Customer"}
                </p>

                {customer.id && onCustomerChanged && (
                  <button
                    type="button"
                    onClick={() => setRenameOpen(true)}
                    disabled={controlsDisabled}
                    className="shrink-0 text-muted-foreground transition hover:text-primary disabled:opacity-50"
                    aria-label="Edit customer name"
                    title="Edit customer name"
                  >
                    <PencilLine className="h-3 w-3" />
                  </button>
                )}

                {customer.points !== undefined && (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary">
                    {Number(customer.points || 0)} pts
                  </span>
                )}
              </div>

              <p className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">
                {customer.phone || "No phone"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {canExpand && (
              <button
                type="button"
                onClick={() => {
                  if (!detailsExpanded && canTopUp && !walletInfo) onCustomerChanged(customer.id);
                  setDetailsExpanded((prev) => !prev);
                }}
                aria-label={
                  detailsExpanded ? "Hide details" : "Show details"
                }
                aria-expanded={detailsExpanded}
                className={`flex h-7 w-7 items-center justify-center rounded-lg border transition active:scale-95 ${
                  detailsExpanded
                    ? "border-primary/30 bg-primary/10 text-primary"
                    : "border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    detailsExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>
            )}

            {hasVisits && (
              <button
                type="button"
                onClick={() => setVisitsOpen(true)}
                aria-label={`Visit history (${Number(customer.visitsCount)})`}
                title={`Visit history (${Number(customer.visitsCount)})`}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-input bg-secondary text-secondary-foreground transition hover:bg-secondary/80 active:scale-95"
              >
                <PersonWalking className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onPickCustomer}
              disabled={controlsDisabled}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-input bg-secondary text-secondary-foreground transition hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Change customer"
            >
              <PencilLine className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {canExpand && detailsExpanded && (
          <div className="mt-2 space-y-1.5 border-t border-primary/15 pt-2 text-[11px] leading-relaxed text-muted-foreground">
            {canTopUp && (
              <p className="flex items-center gap-2">
                <Wallet className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span>
                  Wallet <strong className="text-foreground">{inr(walletInfo?.balance || 0)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setTopupOpen(true)}
                  disabled={controlsDisabled}
                  className="ml-auto rounded-md border border-primary/30 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
                >
                  + Add money
                </button>
              </p>
            )}

            {customer.id && membershipFeatureEnabled && memberships.length > 0 && (
              <div className="flex items-start gap-2">
                <Crown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <div className="min-w-0">
                  {memberships.map((plan) => (
                    <p key={plan.id} className="break-words">
                      <strong className="text-foreground">{plan.planName}</strong>
                      {` · ${inr(plan.remaining)} credit · ${untilDate(plan.expiresAt)}`}
                      {Number(plan.overdrawn) > 0 && (
                        <span className="font-semibold text-danger">{` · ${inr(plan.overdrawn)} overdrawn`}</span>
                      )}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {customer.id && Number(customer.outstandingAmount) > 0 && (
              <p className="flex items-center gap-2">
                <HandCoins className="h-3.5 w-3.5 shrink-0 text-danger" />
                <span>
                  Outstanding{" "}
                  <strong className="text-danger">{inr(customer.outstandingAmount)}</strong>
                </span>
              </p>
            )}

            {posAddress && (
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="break-words">{posAddress}</span>
              </p>
            )}

            {posSchedule && (
              <p className="flex items-center gap-2">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span>{formatSchedule(posSchedule)}</span>
              </p>
            )}

            {posNotes && (
              <p className="flex items-start gap-2">
                <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="break-words">{posNotes}</span>
              </p>
            )}
          </div>
        )}

        {renameOpen && (
          <RenameCustomerDialog
            customer={customer}
            onClose={() => setRenameOpen(false)}
            onSaved={(patch) => onCustomerChanged(customer.id, patch)}
          />
        )}

        {topupOpen && (
          <WalletTopupDialog
            customer={customer}
            balance={walletInfo?.balance || 0}
            onClose={() => setTopupOpen(false)}
            onSaved={() => onCustomerChanged(customer.id, {}, { repick: true })}
          />
        )}

        <CustomerVisitsDialog
          open={visitsOpen}
          onOpenChange={setVisitsOpen}
          customer={customer}
        />
      </div>
    ) : (
      <button
        type="button"
        onClick={onPickCustomer}
        disabled={controlsDisabled}
        className="group flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-input bg-secondary px-3 py-2 text-left text-secondary-foreground transition hover:border-primary/30 hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground/70 transition group-hover:text-primary">
            <UserRound className="h-4 w-4" />
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <p className="truncate text-xs font-semibold text-foreground">
              Walk-in / Add customer
            </p>

            <span className="hidden text-[11px] text-muted-foreground sm:inline">
              · optional
            </span>
          </div>
        </div>

        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground ring-1 ring-border transition group-hover:bg-primary group-hover:text-primary-foreground group-hover:ring-primary">
          <Plus className="h-3.5 w-3.5" />
        </div>
      </button>
    )
  );
}
