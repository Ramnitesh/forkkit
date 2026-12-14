"use client";

import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";

import DataList from "@/components/common/data-list";
import PageHeader from "@/components/common/page-header";
import SearchInput from "@/components/common/search-input";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { partnerApi } from "@/components/partner/partnerApi";
import StoreSlugLink from "@/components/ui/store-slug-link";

const STATUS = {
  pending: ["warning", "Awaiting payment"],
  qualified: ["success", "Paying customer"],
  rejected: ["danger", "Rejected"],
};

const columns = [
  {
    key: "merchant",
    header: "Merchant",
    cell: (referral) => (
      <div className="min-w-0">
        <p className="font-medium text-foreground">{referral.tenantName || "Unnamed store"}</p>
        <p className="text-xs text-muted-foreground">
          <StoreSlugLink slug={referral.tenantSlug} prefix="" fallback={null} />
        </p>
      </div>
    ),
  },
  {
    key: "referrer",
    header: "Referred by",
    cell: (referral) => (
      <>
        {referral.accountName || "-"}
        {referral.accountType && (
          <span className="ml-1 text-xs capitalize text-muted-foreground">
            ({referral.accountType.replace("_", " ")})
          </span>
        )}
      </>
    ),
  },
  {
    key: "code",
    header: "Code",
    cell: (referral) => <span className="font-mono text-xs">{referral.referralCode || "-"}</span>,
  },
  {
    key: "status",
    header: "Status",
    cell: (referral) => {
      const [tone, text] = STATUS[referral.status] || ["neutral", referral.status];
      return <StatusBadge tone={tone}>{text}</StatusBadge>;
    },
  },
  {
    key: "firstPayment",
    header: "First payment",
    cell: (referral) =>
      referral.firstPaymentAt ? new Date(referral.firstPaymentAt).toLocaleDateString("en-IN") : "-",
  },
];

export default function PartnerReferralsPage() {
  const [referrals, setReferrals] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await partnerApi("referrals");

      setReferrals(data.referrals || []);
    } catch (err) {
      setError(err?.message || "Unable to load referrals.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const query = search.trim().toLowerCase();
  const matches = (referrals || []).filter((referral) =>
    [referral.tenantName, referral.tenantSlug, referral.accountName, referral.referralCode].some((value) =>
      String(value || "").toLowerCase().includes(query),
    ),
  );
  const { pageRows, pagination } = useClientPagination(matches, query);

  return (
    <div>
      <PageHeader title="My Referrals" description="Merchants attributed to your link or your team's links." />

      {Boolean(referrals?.length) && (
        <div className="mb-4 flex">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search merchant, referrer or code..."
            label="Search referrals"
            className="max-w-xl"
          />
        </div>
      )}

      <DataList
        columns={columns}
        rows={pageRows}
        loading={!referrals && !error}
        error={error}
        pagination={pagination}
        itemLabel="referrals"
        empty={{
          icon: Users,
          title: query ? "No matching referrals" : "No merchants yet",
          description: query ? "Try a different search." : "Share your referral link to get started.",
        }}
      />
    </div>
  );
}
