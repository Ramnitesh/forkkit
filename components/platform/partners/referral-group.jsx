"use client";

import DataList from "@/components/common/data-list";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { Pill } from "./pills";

const columns = [
  { key: "store", header: "Store", cell: (referral) => <span className="font-medium text-foreground">{referral.tenantName || "Unnamed store"}</span> },
  { key: "slug", header: "Slug", cell: (referral) => <StoreSlugLink slug={referral.tenantSlug} prefix="" /> },
  { key: "code", header: "Code", cell: (referral) => <span className="font-mono text-xs">{referral.referralCode || "-"}</span> },
  { key: "channel", header: "Channel", cell: (referral) => <span className="capitalize">{referral.channel || "-"}</span> },
  { key: "status", header: "Status", cell: (referral) => <Pill status={referral.status} /> },
  {
    key: "firstPayment",
    header: "First payment",
    cell: (referral) => (referral.firstPaymentAt ? new Date(referral.firstPaymentAt).toLocaleDateString("en-IN") : "-"),
  },
];

/**
 * A titled list of the merchants one account brought in. Reused for the
 * partner's own referrals and for each team member's, so the admin
 * reads the same shape wherever they look.
 */
export function ReferralGroup({ title, referrals, nested = false }) {
  if (!referrals?.length) {
    if (nested) return null;

    return (
      <div className="px-4 py-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title}
        </div>

        <div className="mt-2 text-sm text-muted-foreground">No referrals yet.</div>
      </div>
    );
  }

  return (
    <div className={nested ? "mt-2" : "px-4 py-3"}>
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title} <span className="text-muted-foreground/50">({referrals.length})</span>
      </div>

      <div className="mt-2 overflow-hidden rounded-lg md:border md:border-border">
        <DataList bare columns={columns} rows={referrals} />
      </div>
    </div>
  );
}
