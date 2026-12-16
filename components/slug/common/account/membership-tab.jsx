"use client";

import { useCallback, useEffect, useState } from "react";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { AccountPager } from "./account-pager";
import Link from "next/link";
import { ChevronRight, Crown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getTenantUrl } from "@/lib/business/navigation";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { inr, formatDate } from "./format";
import MembershipView from "./membership-view";

/* =========================================================
   MEMBERSHIP TAB

   The member's plans as a list; one is opened at a time (see
   membership-view). In a shared run a cohort member
   shows their name, or their number when the counter enrolled
   them without one; the API sends nothing else.
   ========================================================= */

export function MembershipTab({ slug }) {
    const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  /* Which membership and section are open, kept in the URL for Back. */
  const [view, setView] = useState({ membership: "", section: "" });
  const [pushed, setPushed] = useState(false);
  const { pageRows, pagination } = useClientPagination(data?.memberships || [], "", 5);

  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);

      setView({ membership: params.get("membership") || "", section: params.get("view") || "" });
    };

    read();
    window.addEventListener("popstate", read);

    return () => window.removeEventListener("popstate", read);
  }, []);

  function show(patch, mode) {
    const next = { ...view, ...patch };
    const params = new URLSearchParams(window.location.search);

    params.set("tab", "membership");

    for (const [key, value] of [["membership", next.membership], ["view", next.section]]) {
      if (value) params.set(key, value);
      else params.delete(key);
    }

    const url = `${window.location.pathname}?${params}`;

    if (mode === "push") {
      window.history.pushState(null, "", url);
      setPushed(true);
    } else window.history.replaceState(window.history.state, "", url);

    setView(next);
  }

  function closeMembership() {
    if (pushed) {
      setPushed(false);
      window.history.back();
    } else show({ membership: "", section: "" }, "replace");
  }

  const load = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      setLoading(false);

      return;
    }

    try {
      const res = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        { headers: customerAuthHeaders(slug, stored.token) },
      );

      const result = await res.json();

      if (res.ok) setData(result);
    } catch {
      /* keep prior state */
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data?.enabled) {
    return (
      <Card className="p-8 text-center">
        <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          This store doesn&apos;t offer memberships.
        </p>
      </Card>
    );
  }

  const memberships = data.memberships || [];

  if (!memberships.length) {
    return (
      <Card className="p-8 text-center">
        <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          You&apos;re not a member yet.
        </p>

        <Link href={getTenantUrl(slug, "/membership")}>
          <Button
            size="sm"
            className="mt-4 border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

          >
            Browse plans
          </Button>
        </Link>
      </Card>
    );
  }

  const selected =
    memberships.length === 1
      ? memberships[0]
      : memberships.find((membership) => String(membership.id) === view.membership);

  if (selected) {
    return (
      <MembershipView
        key={selected.id}
        slug={slug}
        mine={selected}
        section={view.section}
        onSection={(section) => show({ section }, "replace")}
        onBack={memberships.length > 1 ? closeMembership : undefined}
      />
    );
  }

  return (
    <div className="space-y-3">
      {pageRows.map((membership) => (
        <MembershipRow
          key={membership.id}
          membership={membership}
          onOpen={() => show({ membership: String(membership.id), section: "" }, "push")}
        />
      ))}
      <AccountPager pagination={pagination} itemLabel="memberships" />
    </div>
  );
}

function MembershipRow({ membership: mine, onOpen }) {
  const due = Number((mine.isShared ? mine.sharedRun?.groupDue : mine.due) || 0);

  return (
    <button type="button" onClick={onOpen} className="block w-full text-left">
      <Card className="flex items-center gap-3 p-4">
        <Crown className="h-5 w-5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{mine.planName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {mine.isShared ? `Shared · ${mine.sharedRun?.groupName || "group"}` : "Individual"} ·{" "}
            {mine.status === "active" ? `till ${formatDate(mine.expiresAt)}` : mine.status}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-bold">{inr(mine.remaining)}</p>
          <p className={`text-[11px] ${due > 0 ? "font-semibold text-red-600" : "text-muted-foreground"}`}>
            {due > 0 ? `${mine.isShared ? "Group due" : "Due"} ${inr(due)}` : "left"}
          </p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Card>
    </button>
  );
}
