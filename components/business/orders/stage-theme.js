import { getOrderPaymentState } from "@/lib/payments/order-payment-state";

/**
 * Classify a record's payment state for the list.
 *
 * THE shared resolver (`lib/payments/order-payment-state.js`) - the same one the
 * POS register reads. It used to live here with the logic inline, and the
 * moment the register grew its own read of the money columns the two
 * screens began to disagree on closed records: a row said "Nothing to pay"
 * while the same record was open in the register as "Payment refunded".
 * One function, imported by both, is the only way they cannot drift.
 *
 * It reads only the stored columns the list query already returns
 * (`paymentStatus`, `paymentAmount`, `walletApplied`,
 * `membershipWalletPaid`, `membershipDiscount`) and labels them. It does
 * not recompute what is owed - the server stays the only authority on
 * the bill - so a row can never disagree with the detail view.
 */
export const getPaymentState = getOrderPaymentState;

export const PAYMENT_STATE_STYLES = {
  paid: "border-success/30 bg-success-surface text-success-foreground",
  refunded: "border-warning/30 bg-warning-surface text-warning-foreground",
  nothing: "border-border bg-muted text-muted-foreground",
  partial: "border-warning/30 bg-warning-surface text-warning-foreground",
  outstanding: "border-warning/30 bg-warning-surface text-warning-foreground",
  pending: "border-border bg-muted text-muted-foreground",
  wallet: "border-info/30 bg-info-surface text-info-foreground",
  membership: "border-primary/30 bg-primary/10 text-primary",
  cod: "border-border bg-muted text-muted-foreground",
  unpaid: "border-danger/30 bg-danger-surface text-danger-foreground",
};

/*
 * The workflow steps are tenant-configured, but the canonical status keys
 * behind them are stable. Styling by key (rather than by fixed Stage 1..4)
 * means renaming or reordering a step keeps its familiar colour, and a new
 * delivery step does not inherit a random "stage 5" look.
 */
export const STAGE_THEMES = {
  pending: {
    dot: "bg-warning",
    text: "text-warning",
    activeBg: "bg-warning-surface",
    activeBorder: "border-warning",
    hover: "hover:border-warning/40 hover:bg-muted",
    badge: "border-warning/30 bg-warning-surface text-warning-foreground",
    badgeActive: "border-warning bg-warning text-warning-foreground",
    arrow: "text-warning",
  },
  confirmed: {
    dot: "bg-violet-500",
    text: "text-violet-600",
    activeBg: "bg-violet-50",
    activeBorder: "border-violet-400",
    hover: "hover:border-violet-300 hover:bg-muted",
    badge: "border-violet-200 bg-violet-50 text-violet-700",
    badgeActive: "border-violet-500 bg-violet-500 text-white",
    arrow: "text-violet-500",
  },
  preparing: {
    dot: "bg-info",
    text: "text-info",
    activeBg: "bg-info-surface",
    activeBorder: "border-info",
    hover: "hover:border-info/40 hover:bg-muted",
    badge: "border-info/30 bg-info-surface text-info-foreground",
    badgeActive: "border-info bg-info text-info-foreground",
    arrow: "text-info",
  },
  ready: {
    dot: "bg-teal-500",
    text: "text-teal-600",
    activeBg: "bg-teal-50",
    activeBorder: "border-teal-400",
    hover: "hover:border-teal-300 hover:bg-muted",
    badge: "border-teal-200 bg-teal-50 text-teal-700",
    badgeActive: "border-teal-500 bg-teal-500 text-white",
    arrow: "text-teal-500",
  },
  in_transit: {
    dot: "bg-info",
    text: "text-info",
    activeBg: "bg-info-surface",
    activeBorder: "border-info",
    hover: "hover:border-info/40 hover:bg-muted",
    badge: "border-info/30 bg-info-surface text-info-foreground",
    badgeActive: "border-info bg-info text-info-foreground",
    arrow: "text-info",
  },
  delivered: {
    dot: "bg-success",
    text: "text-success",
    activeBg: "bg-success-surface",
    activeBorder: "border-success",
    hover: "hover:border-success/40 hover:bg-muted",
    badge: "border-success/30 bg-success-surface text-success-foreground",
    badgeActive: "border-success bg-success text-success-foreground",
    arrow: "text-success",
  },
  completed: {
    dot: "bg-success",
    text: "text-success",
    activeBg: "bg-success-surface",
    activeBorder: "border-success",
    hover: "hover:border-success/40 hover:bg-muted",
    badge: "border-success/30 bg-success-surface text-success-foreground",
    badgeActive: "border-success bg-success text-success-foreground",
    arrow: "text-success",
  },
  cancelled: {
    dot: "bg-slate-600",
    text: "text-slate-700",
    activeBg: "bg-slate-200",
    activeBorder: "border-slate-600",
    hover: "hover:border-slate-400 hover:bg-muted",
    badge: "border-slate-300 bg-slate-100 text-slate-700",
    badgeActive: "border-slate-600 bg-slate-600 text-white",
    arrow: "text-slate-600",
  },
  orphan: {
    dot: "bg-muted-foreground/60",
    text: "text-muted-foreground",
    activeBg: "bg-muted",
    activeBorder: "border-border",
    hover: "hover:border-border hover:bg-muted",
    badge: "border-border bg-muted text-muted-foreground",
    badgeActive: "border-border bg-secondary text-secondary-foreground",
    arrow: "text-muted-foreground",
  },
};

export const DEFAULT_STAGE_THEME = STAGE_THEMES.orphan;

export const STAGE_HINTS = {
  pending: "Action needed: Confirm",
  confirmed: "Ready to prepare",
  preparing: "In progress",
  ready: "Ready for pickup/service",
  in_transit: "Out for delivery",
  delivered: "Awaiting completion",
  completed: "Delivered & checked out",
  cancelled: "Void or refunded",
  orphan: "Unclassified statuses",
};

/*
 * Old bookmarks used the fixed Stage 1..4 vocabulary. The workflow now has
 * separate steps, so map each legacy bucket onto the first still-visible step
 * it used to contain. That keeps deep links close to their original meaning
 * instead of dropping the visitor on the first step.
 */
export const LEGACY_STAGE_FALLBACKS = {
  stage1: ["pending"],
  stage2: ["confirmed", "preparing"],
  stage3: ["ready", "in_transit", "delivered"],
  stage4: ["completed"],
};

export function stageForLegacyKey(key, stages) {
  const candidates = LEGACY_STAGE_FALLBACKS[key];

  if (!candidates) return null;

  for (const candidate of candidates) {
    const match = stages.find((stage) => stage.key === candidate);

    if (match) return match.key;
  }

  return null;
}
