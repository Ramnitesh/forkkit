import { LogOut, Plus, RefreshCw, Trash2, IndianRupee, XCircle } from "lucide-react";

/*
 * What can be done to one membership, for the member list and the membership's own page.
 * A shared member adds funds or leaves; a solo member renews, collects a due, or cancels.
 */
export function memberActions({ membership, shared, onAction, onTopup, groupDue = 0, planPrice = 0 }) {
  const active = membership.status === "active";
  const unused = !Number(membership.usesCount || 0);
  const remove = unused && {
    label: shared ? "Delete" : "Delete duplicate",
    icon: Trash2,
    onSelect: () => onAction?.({ type: "delete", membership }),
    destructive: true,
  };

  if (shared) {
    return [
      active && (groupDue > 0 || !planPrice) && { label: "Add funds", icon: Plus, onSelect: () => onTopup?.(membership) },
      active && { label: "Withdraw", icon: LogOut, onSelect: () => onAction?.({ type: "withdraw", membership }) },
      remove,
    ];
  }

  return [
    active && { label: "Renew", icon: RefreshCw, onSelect: () => onAction?.({ type: "renew", membership }) },
    (Number(membership.due) > 0 || active) && {
      label: Number(membership.due) > 0 ? "Collect due" : "Collect more",
      icon: IndianRupee,
      onSelect: () => onAction?.({ type: "collect-due", membership }),
    },
    active && { label: "Cancel membership", icon: XCircle, onSelect: () => onAction?.({ type: "cancel", membership }) },
    remove,
  ];
}
