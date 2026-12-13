"use client";

import { Sparkles, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ICONS } from "./icons";
import {
  isPurchasedFeature,
  isFeatureActive,
  daysLeft,
  formatDate,
  inr,
} from "./feature-utils";
import { getFeatureMessaging } from "./messaging";
import { getCardStyles } from "./card-styles";
import { ManagePanel } from "./manage-panel";
import { CardFooter } from "./card-footer";

export function FeatureCard({
  feature,
  selected,
  openDetails,
  manageKey,
  configKey,
  closeConfig,
  closeManage,
  openConfig,
  toggleSelect,
  busyKey,
  deactivate,
  openManage,
}) {
  const Icon = ICONS[feature.icon] || Sparkles;

  /*
   * `state` comes from the server: active / pending / expired /
   * deactivated / available. `activation` is the underlying row
   * (startedAt, expiresAt, amount, paymentRef) when one exists.
   * An open renewal request reports state "pending" while the
   * activation row is still active - keep it manageable.
   */
  const isOwned = isPurchasedFeature(feature);
  const isActive = isOwned && isFeatureActive(feature);
  const isPending = feature.state === "pending";
  const isSelected = selected.includes(feature.key);

  const { cardPalette, statusPalette, statusMeta } = getCardStyles({ feature, isPending, isSelected, isActive });
  const StatusIcon = statusMeta.Icon;

  /*
   * A feature the platform prices at zero is free - and free is
   * lifetime, not a year: there is nothing to renew and no expiry
   * to count down. A paid feature counts down from its activation
   * row's expiry.
   */
  const isFree = Number(feature.yearlyPrice || 0) <= 0;

  const left =
    isActive && feature.activation
      ? daysLeft(feature.activation.expiresAt)
      : null;

  /*
   * The "purchased" line under the description: for an active
   * feature it names when it was activated and when it expires
   * (or "Lifetime" when free); for one awaiting approval it says
   * so rather than offering a button that would be a no-op.
   */
  const renderActivationBadge = () => {
    if (isActive) {
      const expiry = isFree
        ? "Free for life"
        : feature.activation?.expiresAt
          ? `Renews ${formatDate(feature.activation.expiresAt)}`
          : null;

      return expiry ? (
        <p
          className={`mt-0.5 text-left text-[10px] font-medium leading-4 ${statusPalette.detail}`}
        >
          {expiry}
        </p>
      ) : null;
    }

    /*
     * A lapsed row keeps its dates, so an expired feature can
     * still say when it ran out - that is the prompt to renew.
     */
    if (
      feature.state === "expired" &&
      feature.activation?.expiresAt
    ) {
      return (
        <p className="mt-0.5 text-left text-xs font-medium leading-4 text-amber-700">
          Ended {formatDate(feature.activation.expiresAt)}
        </p>
      );
    }

    return null;
  };

  const handleFeatureClick = (event) => {
    if (
      event.target.closest(
        "button, a, input, select, textarea",
      )
    ) {
      return;
    }

    openDetails(feature);
  };

  return (
    <Card
      className={`group relative flex min-h-0 flex-col overflow-hidden rounded-xl border p-3 shadow-sm transition-colors duration-150 ${
        isActive || isPending || isSelected
          ? statusPalette.card
          : `border-slate-200 bg-white ${cardPalette.hover} hover:border-primary/30 hover:shadow-md`
      } cursor-pointer`}
      onClick={handleFeatureClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm ring-1 ring-black/5 ${
              isActive || isPending || isSelected
                ? statusPalette.icon
                : cardPalette.icon
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold leading-5 tracking-tight text-slate-900 sm:text-base">
              {feature.label}
            </h3>
            <p className="mt-0.5 text-xs leading-4 text-slate-500">
              {getFeatureMessaging(feature).title}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end">
          <div className="min-w-[112px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-right shadow-sm">
            {isFree ? (
              <p
                className={`text-sm font-bold sm:text-base ${cardPalette.free}`}
              >
                Free for life
              </p>
            ) : (
              <>
                <p className="whitespace-nowrap text-base font-extrabold leading-5 tracking-tight text-slate-950 sm:text-xl">
                  {inr(feature.yearlyPrice)}
                </p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  per year
                </p>
                <p className="mt-1 whitespace-nowrap text-[11px] font-medium text-slate-600">
                  {inr(
                    Number(feature.yearlyPrice || 0) / 12,
                  )}{" "}
                  / month
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span
          className={`inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${statusMeta.badge}`}
        >
          <StatusIcon className="h-3 w-3" />
          {statusMeta.label}
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 shrink-0 rounded-lg px-1.5 text-[11px] font-semibold text-primary hover:bg-primary/5 hover:text-primary"
          onClick={() => openDetails(feature)}
          aria-label={`See what ${feature.label} includes`}
        >
          See what’s included
          <ArrowRight className="ml-1 h-3 w-3" />
        </Button>
      </div>

      <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-600">
        {getFeatureMessaging(feature).benefit}
      </p>

      {/* Manage panel */}
      {manageKey === feature.key && isActive ? (
        <ManagePanel
          feature={feature}
          isFree={isFree}
          left={left}
          configKey={configKey}
          closeConfig={closeConfig}
          manageKey={manageKey}
          closeManage={closeManage}
          openConfig={openConfig}
          isSelected={isSelected}
          toggleSelect={toggleSelect}
          busyKey={busyKey}
          deactivate={deactivate}
        />
      ) : (
        <CardFooter
          isActive={isActive}
          isFree={isFree}
          left={left}
          isPending={isPending}
          isSelected={isSelected}
          renderActivationBadge={renderActivationBadge}
          feature={feature}
          openManage={openManage}
          toggleSelect={toggleSelect}
        />
      )}
    </Card>
  );
}
