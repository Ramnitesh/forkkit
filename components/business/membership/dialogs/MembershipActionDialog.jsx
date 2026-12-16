"use client";

import ConfirmDialog from "@/components/ui/confirm-dialog";

import { inr } from "../utils";
import CollectDueDialog from "./CollectDueDialog";

/* title, confirm button, button while working */
const COPY = {
  delete: ["Delete this membership?", "Confirm delete", "Deleting..."],
  cancel: ["Cancel this membership?", "Confirm cancellation", "Cancelling..."],
  withdraw: ["Withdraw this member?", "Withdraw", "Withdrawing..."],
  "cancel-shared": ["Cancel this shared membership?", "Confirm cancellation", "Cancelling..."],
  "delete-shared": ["Delete this shared membership?", "Confirm delete", "Deleting..."],
};

function actionMessage({ type, membership, group }) {
  if (type === "cancel-shared") {
    return `Cancel ${group.name} for every member? Benefits stop and unused balances are not automatically refunded.`;
  }

  if (type === "delete-shared") {
    return `Delete ${group.name}'s current term for every member? Wallet payments and wallet credit are reversed. It can't be deleted once any member has used it.`;
  }

  const name = membership.customerName || membership.customerPhone;

  if (type === "withdraw") {
    return `Withdraw ${name} from this shared membership? ${inr(membership.remaining)} they paid and haven't used goes back to their wallet, and the group due goes up.`;
  }

  if (type === "delete") {
    return `Delete ${name}'s ${membership.planName} membership? Any wallet payment and wallet credit for this unused membership will be reversed. Memberships used by an order cannot be deleted.`;
  }

  return `Cancel ${name}'s ${membership.planName} membership? Their membership benefits will stop. Any unused balance is not automatically refunded.`;
}

export default function MembershipActionDialog({ action, busy, onCancel, onConfirm }) {
  if (action?.type === "collect-due") {
    return <CollectDueDialog membership={action.membership} busy={busy} onCancel={onCancel} onConfirm={onConfirm} />;
  }

  const [title, confirmText, busyText] = COPY[action?.type] || COPY.cancel;

  return (
    <ConfirmDialog
      open={Boolean(action)}
      title={title}
      message={action ? actionMessage(action) : ""}
      confirmText={busy ? busyText : confirmText}
      cancelText="Go back"
      destructive
      busy={busy}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
