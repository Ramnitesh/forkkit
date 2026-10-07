"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Crown,
  CheckCircle2,
  Loader2,
  LogIn,
  BadgeCheck,
} from "lucide-react";
import { toast } from "sonner";

import { getTenantUrl } from "@/lib/navigation";
import { getReadableColor, getReadableTextColor } from "@/lib/utils";

import { tokenKey } from "@/lib/customer-session";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

function formatDate(value) {
  if (!value) return "—";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function StorefrontMembershipPage() {
  const { slug } = useParams();

  const router = useRouter();

  const [tenant, setTenant] = useState(null);
  const [data, setData] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState("");
  const [showTopup, setShowTopup] = useState(false);
  const [topupAmount, setTopupAmount] = useState("");
  const [topping, setTopping] = useState(false);

  useEffect(() => {
    if (!slug) return;

    const storedToken = localStorage.getItem(tokenKey(slug));

    setToken(storedToken);

    fetch(`/api/tenant/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((result) => setTenant(result?.tenant || null))
      .catch(() => {});

    /*
     * The API only returns `myMembership` for a logged-in customer, so
     * the token has to ride along on the very first load too —
     * otherwise a member lands here and sees the "Log in to join" card.
     */
    fetch(`/api/tenant/${encodeURIComponent(slug)}/membership`, {
      headers: storedToken ? { Authorization: `Bearer ${storedToken}` } : {},
    })
      .then((r) => r.json())
      .then((result) => setData(result))
      .catch(() => setData({ enabled: false, plans: [] }))
      .finally(() => setLoading(false));
  }, [slug]);

  async function join(planId) {
    if (!token) {
      toast.error("Log in first to join a membership");

      router.push(getTenantUrl(slug, "/account"));

      return;
    }

    if (
      !confirm(
        "Join this plan? The price will be paid from your wallet balance.",
      )
    ) {
      return;
    }

    setJoining(planId);

    try {
      const res = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ planId }),
        },
      );

      const result = await res.json();

      if (!res.ok) throw new Error(result.error || "Unable to join");

      toast.success("Welcome to the membership! 🎉");

      /*
       * Refresh so the active-membership banner shows.
       */
      const refreshed = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      setData(await refreshed.json());
    } catch (error) {
      toast.error(error.message);
    } finally {
      setJoining("");
    }
  }

  async function contribute(event) {
    event.preventDefault();

    const amount = Math.max(0, Number(topupAmount || 0));

    if (!amount) {
      toast.error("Enter an amount");
      return;
    }

    setTopping(true);

    try {
      const res = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "contribute",
            membershipId: data.myMembership.id,
            amount,
          }),
        },
      );

      const result = await res.json();

      if (!res.ok)
        throw new Error(result.error || "Unable to add contribution");

      toast.success("Contribution added! 🎉");

      setShowTopup(false);

      setTopupAmount("");

      const refreshed = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      setData(await refreshed.json());
    } catch (error) {
      toast.error(error.message);
    } finally {
      setTopping(false);
    }
  }

  const primary = tenant?.primaryColor || "#111827";

  /*
   * The shared banner reports the POOL, not this member's own slice —
   * `sharedRun.pool` is summed across everyone in the run, so the figure
   * matches the balance the group actually draws from. Falls back to the
   * member's own numbers if the cohort failed to load.
   */
  const sharedPool = data?.myMembership?.sharedRun?.pool || {
    contributed: data?.myMembership?.contributed || 0,
    remaining: data?.myMembership?.remaining || 0,
  };

  return (
    <main className="min-h-screen bg-neutral-50 pb-10">
      <div className="mx-auto w-full max-w-2xl px-4 pt-4 sm:px-6">
        {/* Header */}
        <div className="mb-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition hover:bg-neutral-100"
            aria-label="Go back"
          >
            <ArrowLeft size={19} />
          </button>

          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-neutral-500">
              {tenant?.name || "Business"}
            </p>

            <h1 className="truncate text-xl font-bold text-neutral-900">
              Memberships
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
          </div>
        ) : !data?.enabled ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center">
            <Crown size={30} className="mx-auto text-neutral-300" />
            <p className="mt-3 text-sm text-neutral-500">
              This store doesn't offer memberships yet.
            </p>
          </div>
        ) : (
          <>
            {/* Active membership banner */}
            {data.myMembership ? (
              <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-center gap-3">
                  <BadgeCheck size={22} className="shrink-0 text-amber-600" />
                  <div>
                    <p className="text-sm font-bold text-amber-900">
                      {data.myMembership.planName} member
                    </p>
                    <p className="text-xs text-amber-700">
                      {data.myMembership.discountPercent}% off
                      {data.myMembership.applicableNames?.length
                        ? " eligible items"
                        : " every order & booking"}{" "}
                      · valid till {formatDate(data.myMembership.expiresAt)}
                    </p>
                  </div>
                </div>

                {data.myMembership.usesRemaining !== null && (
                  <p className="mt-2 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">
                    {data.myMembership.usesRemaining} use
                    {data.myMembership.usesRemaining === 1 ? "" : "s"} remaining
                  </p>
                )}

                {data.myMembership.isShared && (
                  <div className="mt-2 rounded-xl bg-amber-100 px-3 py-2">
                    {/*
                     * Pool figures, not this member's slice — the API
                     * sums the run so the number here matches the
                     * shared balance the whole group draws from.
                     */}
                    <p className="text-xs text-amber-800">
                      Shared membership
                      {data.myMembership.sharedRun?.groupName
                        ? ` · ${data.myMembership.sharedRun.groupName}`
                        : ""}
                      {data.myMembership.sharedRun?.memberCount
                        ? ` · ${data.myMembership.sharedRun.memberCount} members`
                        : ""}{" "}
                      · pooled <b>{inr(sharedPool.contributed)}</b> · left{" "}
                      <b>{inr(sharedPool.remaining)}</b>
                    </p>

                    <div className="mt-1.5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowTopup(true)}
                        className="text-xs font-bold text-amber-900 underline underline-offset-2"
                      >
                        Top up
                      </button>

                      <Link
                        href={`${getTenantUrl(slug, "/account")}?tab=membership`}
                        className="text-xs font-semibold text-amber-800 underline underline-offset-2"
                      >
                        View members
                      </Link>
                    </div>
                  </div>
                )}

                {Array.isArray(data.myMembership.benefits) &&
                  data.myMembership.benefits.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {data.myMembership.benefits.map((benefit) => (
                        <li
                          key={benefit}
                          className="flex items-start gap-1.5 text-xs text-amber-900"
                        >
                          <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
                          {benefit}
                        </li>
                      ))}
                    </ul>
                  )}

                {Array.isArray(data.myMembership.applicableNames) &&
                  data.myMembership.applicableNames.length > 0 && (
                    <p className="mt-2 text-[11px] leading-relaxed text-amber-700">
                      Covers: {data.myMembership.applicableNames.join(", ")}
                    </p>
                  )}
              </div>
            ) : !token ? (
              <Link
                href={getTenantUrl(slug, "/account")}
                className="mb-5 flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-4 transition hover:bg-neutral-50"
              >
                <LogIn size={20} className="shrink-0 text-neutral-500" />
                <div>
                  <p className="text-sm font-semibold text-neutral-900">
                    Log in to join
                  </p>
                  <p className="text-xs text-neutral-500">
                    Memberships are paid from your wallet balance.
                  </p>
                </div>
              </Link>
            ) : null}

            {/* Plans */}
            {!data.plans.length ? (
              <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center">
                <Crown size={30} className="mx-auto text-neutral-300" />
                <p className="mt-3 text-sm text-neutral-500">
                  No membership plans available right now.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.plans.map((plan) => (
                  <div
                    key={plan.id}
                    className="rounded-2xl border border-neutral-200 bg-white p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Crown
                            size={16}
                            style={{ color: getReadableTextColor(primary, "#ffffff") }}
                          />
                          <p className="font-bold text-neutral-900">
                            {plan.name}
                          </p>
                        </div>
                        {plan.description && (
                          <p className="mt-0.5 text-xs text-neutral-500">
                            {plan.description}
                          </p>
                        )}
                      </div>

                      <p className="shrink-0 text-lg font-extrabold text-neutral-900">
                        {plan.price > 0 ? inr(plan.price) : "Free"}
                        {plan.durationDays ? (
                          <span className="text-xs font-medium text-neutral-400">
                            {" "}
                            /{plan.durationDays}d
                          </span>
                        ) : null}
                      </p>
                    </div>

                    {plan.discountPercent > 0 && (
                      <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">
                        <CheckCircle2 size={13} />
                        {plan.discountPercent}% off
                        {(plan.applicableProductIds?.length || 0) > 0 ||
                        (plan.applicableCategoryIds?.length || 0) > 0
                          ? " eligible items"
                          : " orders, services & bookings"}
                      </p>
                    )}

                    {plan.maxUsesPerMembership ? (
                      <p className="mt-1.5 text-xs font-medium text-neutral-500">
                        {plan.maxUsesPerMembership} uses during the plan
                      </p>
                    ) : null}

                    {plan.walletCredit > 0 ? (
                      <p className="mt-1.5 text-xs font-medium text-green-700">
                        + {inr(plan.walletCredit)} wallet credit on joining
                      </p>
                    ) : null}

                    {Array.isArray(plan.benefits) &&
                      plan.benefits.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {plan.benefits.map((benefit) => (
                            <li
                              key={benefit}
                              className="flex items-start gap-1.5 text-xs text-neutral-600"
                            >
                              <CheckCircle2
                                size={13}
                                className="mt-0.5 shrink-0 text-green-600"
                              />
                              {benefit}
                            </li>
                          ))}
                        </ul>
                      )}

                    {!data.myMembership && (
                      <button
                        onClick={() => join(plan.id)}
                        disabled={joining === plan.id}
                        className="mt-3 w-full rounded-xl px-4 py-3 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
                        style={{
                          backgroundColor: primary,
                          color: getReadableColor(primary),
                        }}
                      >
                        {joining === plan.id ? (
                          <Loader2 size={16} className="mx-auto animate-spin" />
                        ) : plan.price > 0 ? (
                          `Join for ${inr(plan.price)} — from wallet`
                        ) : (
                          "Join free"
                        )}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <p className="mt-4 text-center text-xs text-neutral-400">
              Discounts apply automatically at checkout and on bookings.
            </p>
          </>
        )}
      </div>

      {/* Top up share dialog */}
      {showTopup && data.myMembership?.isShared && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-neutral-900">
              Top up your share
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Adds to your {data.myMembership.planName} contribution. Paid from
              your wallet balance.
            </p>
            <form onSubmit={contribute} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-700">
                  Amount ₹ *
                </label>
                <input
                  type="number"
                  min="0"
                  autoFocus
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  placeholder="1000"
                  required
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-neutral-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTopup(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-semibold text-neutral-600 hover:bg-neutral-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={topping}
                  className="rounded-xl px-4 py-2.5 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor: primary,
                    color: getReadableColor(primary),
                  }}
                >
                  {topping ? (
                    <Loader2 size={16} className="mx-auto animate-spin" />
                  ) : (
                    "Add contribution"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
