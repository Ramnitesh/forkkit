"use client";

/*
 * Collecting one bill: the amount, then how it is paid. A new way to pay
 * belongs here (or in PaymentPanel), not on the cart.
 */

import { Loader2 } from "lucide-react";

import Modal from "@/components/ui/modal";
import { inr } from "@/components/pos/shared/pos-utils";
import MembershipChoices from "./membership-choices";
import PaymentPanel from "./payment-panel";

export default function PaymentScreen({
  open,
  onClose,
  customerName,
  itemCount,
  membershipDiscount,
  loading,
  membershipChoices,
  onMembershipChange,
  chargeButton,
  ...panel
}) {
  const showChoices = panel.paymentMode === "membership" && membershipChoices.length > 1;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Collect payment"
      description={`${customerName || "Walk-in"} · ${itemCount} item${itemCount === 1 ? "" : "s"}`}
      maxWidth="max-w-md"
      footer={<div className="w-full">{chargeButton}</div>}
      bodyClassName="space-y-4"
    >
      <div className="rounded-2xl bg-muted px-4 py-4 text-center">
        <p className="text-xs font-medium text-muted-foreground">To collect</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums text-foreground">{inr(panel.chargeAmount)}</p>
        {membershipDiscount > 0 && (
          <p className="mt-1 text-xs font-semibold text-success">
            Membership discount {inr(membershipDiscount)} applied
          </p>
        )}
      </div>

      {loading && (
        <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading wallet and membership…
        </p>
      )}

      <PaymentPanel
        {...panel}
        membershipChoices={
          showChoices ? (
            <MembershipChoices
              choices={membershipChoices}
              selectedId={panel.membership?.id}
              onSelect={onMembershipChange}
              disabled={panel.controlsDisabled}
            />
          ) : null
        }
      />
    </Modal>
  );
}
