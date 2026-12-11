"use client";

import ConfirmDialog from "@/components/ui/confirm-dialog";

import { inr } from "../utils";

function actionTitle(action) {
  if (action?.type === "delete") return "Delete this membership?";
  if (action?.type === "cancel") return "Cancel this membership?";

  return "Renew this membership?";
}

function actionMessage(action, plans) {
  if (action?.type === "delete") {
    return `Delete ${action.membership.customerName || action.membership.customerPhone}'s duplicate ${action.membership.planName} membership? Any wallet payment and wallet credit for this unused membership will be reversed. Memberships used by an order cannot be deleted.`;
  }

  if (action?.type === "cancel") {
    return `Cancel ${action.membership.customerName || action.membership.customerPhone}'s ${action.membership.planName} membership? Their membership benefits will stop. Any unused balance is not automatically refunded.`;
  }

  const membership = action?.membership;
  const plan = plans.find((item) => item.id === membership?.planId);
  const amount = Number(plan?.price ?? membership?.pricePaid ?? 0);
  const paymentType =
    membership?.paymentType === "wallet"
      ? "charged from the customer's wallet"
      : "recorded as a counter payment";

  return `Renew ${membership?.customerName || membership?.customerPhone}'s ${membership?.planName} membership for ${inr(amount)}? This will be ${paymentType}.`;
}

function actionConfirmText(action, busy) {
  if (busy) {
    if (action?.type === "delete") return "Deleting...";
    if (action?.type === "cancel") return "Cancelling...";

    return "Renewing...";
  }

  if (action?.type === "delete") return "Confirm delete";
  if (action?.type === "cancel") return "Confirm cancellation";

  return "Confirm renewal";
}

export default function MembershipActionDialog({
  action,
  plans = [],
  busy,
  onCancel,
  onConfirm,
}) {
  const open = Boolean(action);

  return (
    <ConfirmDialog
      open={open}
      title={actionTitle(action)}
      message={open ? actionMessage(action, plans) : ""}
      confirmText={actionConfirmText(action, busy)}
      cancelText="Go back"
      destructive={action?.type === "delete" || action?.type === "cancel"}
      busy={busy}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
