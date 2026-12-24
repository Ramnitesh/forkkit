"use client";

import Link from "next/link";
import { useState } from "react";
import useHeldCount from "@/components/business/header/use-held-count";
import HeldItemsModal from "@/components/business/header/held-items-modal";
import { Expand, MonitorSmartphone, PauseCircle, Plus, RefreshCw, Shrink } from "lucide-react";

export default function HeaderActions({
  headerAction,
  refreshAction,
  posActions,
  canUsePos,
  isOrdersPage,
  tenantId,
  tenant,
}) {
  const [heldOpen, setHeldOpen] = useState(false);
  const heldCount = useHeldCount(tenantId);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);

    try {
      await refreshAction.onClick();
    } finally {
      setRefreshing(false);
    }
  };
  /* On the POS screen the POS publishes its own held button; elsewhere it shows once something is held. */
  const showHeldHere = canUsePos && !posActions && heldCount > 0;

  return (
    <>
      {showHeldHere && (
        <button
          type="button"
          onClick={() => setHeldOpen(true)}
          className="relative flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
          title="Held orders"
          aria-label="Held orders"
        >
          <PauseCircle className="h-[17px] w-[17px]" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
            {heldCount}
          </span>
        </button>
      )}
      <HeldItemsModal open={heldOpen} onOpenChange={setHeldOpen} tenant={tenant} tenantId={tenantId} />

      {refreshAction && (
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-60"
          title="Refresh"
          aria-label="Refresh"
        >
          <RefreshCw className={`h-[17px] w-[17px] ${refreshing ? "animate-spin" : ""}`} />
        </button>
      )}

      {/* Primary create action */}
      {headerAction && (
        <>
          <button
            type="button"
            onClick={headerAction.onClick}
            disabled={headerAction.disabled}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-2 text-[11px] font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 sm:px-2.5"
            title={headerAction.label}
            aria-label={headerAction.label}
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{headerAction.label}</span>
            <span className="sm:hidden">New</span>
          </button>
          <span
            aria-hidden="true"
            className="mx-0.5 h-5 w-px bg-neutral-200 sm:mx-1"
          />
        </>
      )}

      {/* POS-only controls */}
      {posActions && (
        <>
          <button
            type="button"
            onClick={posActions.onHeldOrders}
            className="relative flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
            title="Held orders"
            aria-label="Held orders"
          >
            <PauseCircle className="h-[17px] w-[17px]" />
            {posActions.heldCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                {posActions.heldCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={posActions.onToggleFullscreen}
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900 sm:flex"
            title={posActions.fullscreen ? "Exit fullscreen" : "Fullscreen"}
            aria-label="Toggle fullscreen"
          >
            {posActions.fullscreen ? (
              <Shrink className="h-[17px] w-[17px]" />
            ) : (
              <Expand className="h-[17px] w-[17px]" />
            )}
          </button>

          <span
            aria-hidden="true"
            className="mx-0.5 h-5 w-px bg-neutral-200 sm:mx-1"
          />
        </>
      )}

      {/* NEW POS */}
      {canUsePos && isOrdersPage && (
        <>
          <Link
            href="/business/orders?view=pos&newOrder=1"
            onClick={(event) => {
              if (posActions?.onNewOrder) {
                event.preventDefault();
                posActions.onNewOrder();
              }
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2 text-[11px] font-semibold text-primary-foreground transition hover:bg-primary/90"
            title="Start a new POS order"
          >
            <MonitorSmartphone className="h-3.5 w-3.5" />
            <span>New POS</span>
          </Link>

          <span
            aria-hidden="true"
            className="mx-0.5 h-5 w-px bg-neutral-200 sm:mx-1"
          />
        </>
      )}
    </>
  );
}
