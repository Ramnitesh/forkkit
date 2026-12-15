"use client";

import { useCallback, useEffect, useState } from "react";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { AccountPager } from "./account-pager";
import { Loader2, Users, Gift, Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { inr, tintOver } from "./format";

/* =========================================================
   COUPONS TAB

   The customer's own share code, the friends they have brought in, and
   the wallet credit those coupons have actually paid. Only shows when
   the store runs a coupon program - the API sends isActive: false
   otherwise, so the tab renders nothing rather than an empty shell.
   ========================================================= */

const COUPON_STATUS_STYLES = {
  pending: "bg-amber-100 text-amber-800",
  qualified: "bg-blue-100 text-blue-800",
  credited: "bg-green-100 text-green-800",
  expired: "bg-neutral-100 text-neutral-600",
  rejected: "bg-red-100 text-red-700",
};

const COUPON_STATUS_LABELS = {
  pending: "Joined - waiting for their first order",
  qualified: "Order completed - reward on the way",
  credited: "Reward credited",
  expired: "Expired before their first order",
  rejected: "Not eligible",
};

export function CouponsTab({ slug }) {
  const { primary } = useTenantTheme();

  const onBrand = getReadableColor(primary);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  /* Guards a double-tap on Share. Two taps would mint the code twice and
     open two share sheets. */
  const [sharing, setSharing] = useState(false);

  const { pageRows: couponRows, pagination: couponPagination } =
    useClientPagination(data?.coupons || [], "", 8);

  const load = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      setLoading(false);

      return;
    }

    try {
      const res = await fetch("/api/customer/coupons", {
        headers: customerAuthHeaders(slug, stored.token),
      });

      const result = await res.json();

      setData(res.ok ? result : { isActive: false });
    } catch {
      setData({ isActive: false });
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

  if (!data?.isActive) {
    return (
      <Card className="p-8 text-center">
        <Gift className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          This store doesn&apos;t run a coupon program.
        </p>
      </Card>
    );
  }

  /*
   * The message comes from the server rather than being assembled here.
   * There used to be two copies of this sentence - one in the client and one
   * behind /api/customer/coupons/share - which drift apart the moment either
   * is edited. Asking the endpoint also mints the code on demand, so this
   * works for a customer who has never shared before.
   */
  const share = async () => {
    setSharing(true);

    try {
      const res = await fetch("/api/customer/coupons/share", {
        method: "POST",
        headers: customerAuthHeaders(slug, getStoredCustomer(slug)?.token),
      });

      if (!res.ok) throw new Error("Could not build your coupon link");

      const { code, message } = await res.json();

      /* Prefer the native sheet so the customer can pick WhatsApp directly,
         which is where these links actually travel in this market. */
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          /* `message` already ends with the link, so it must not also be
             passed as `url` - the sheet would render it twice. */
          await navigator.share({ title: "Coupon", text: message });

          return;
        } catch (error) {
          /* A dismissed share sheet is not a failure worth reporting. */
          if (error?.name === "AbortError") return;
        }
      }

      try {
        await navigator.clipboard.writeText(message);

        toast.success("Coupon copied to clipboard");
      } catch {
        toast.error("Could not copy - your code is " + code);
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSharing(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(data.code);
      toast.success("Code copied");
    } catch {
      toast.error("Could not copy the code");
    }
  };

  const coupons = data.coupons || [];
  const stats = data.stats || {};

  return (
    <div className="space-y-4">
      {/* THE CODE THAT BROUGHT THIS CUSTOMER IN */}
      {data.sharedBy && (
        <Card className="border-green-200 bg-green-50 p-4">
          <div className="flex items-start gap-3">
            <Gift className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />

            <div className="min-w-0">
              <p className="text-sm font-semibold text-green-900">
                {data.sharedBy.sharerCredited
                  ? `${data.sharedBy.firstName} shared their coupon with you`
                  : "You were invited by " + data.sharedBy.firstName}
              </p>

              {/* The bonus is credited the moment the code binds, so the
                  honest thing to say is "in your wallet" - not "will be
                  credited after your first order". It stops being there if
                  an order is cancelled, and it drops as it is spent, so the
                  amount shown is what is genuinely left rather than the
                  original reward. */}
              {data.sharedBy.rewardAmount > 0 &&
                (data.sharedBy.bonusAvailable > 0 ? (
                  <p className="mt-1 text-xs text-green-800">
                    {inr(data.sharedBy.bonusAvailable)} is in your wallet
                    {data.sharedBy.bonusApplied > 0
                      ? ` - ${inr(data.sharedBy.bonusApplied)} of your ${inr(
                          data.sharedBy.rewardAmount,
                        )} bonus has been used.`
                      : " - use it on your next order."}
                  </p>
                ) : data.sharedBy.bonusHeld ? (
                  /* Credited, not reversed, and none of it left: spent. */
                  <p className="mt-1 text-xs text-green-800">
                    Your {inr(data.sharedBy.rewardAmount)} bonus has been used.
                    Thanks for ordering with us.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-amber-800">
                    Your {inr(data.sharedBy.rewardAmount)} bonus was reversed
                    when an order was cancelled. It comes back if you complete
                    an order.
                  </p>
                ))}

              {!data.sharedBy.sharerCredited && data.sharedBy.bonusHeld && (
                <p className="mt-1 text-xs text-green-800">
                  {data.sharedBy.firstName} gets{" "}
                  {inr(data.sharedBy.sharerRewardAmount)} once you complete your
                  first order.
                </p>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* SHARE CARD */}
      <Card
        className="border-0 p-5"
        style={{
          background: primary,
          color: onBrand,
        }}
      >
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide opacity-80">
          <Gift className="h-4 w-4" />
          Your coupon code
        </div>

        <div className="mt-2 flex items-center gap-3">
          <span className="font-mono text-3xl font-bold tracking-[0.2em]">
            {data.code || "-"}
          </span>

          {data.code && (
            <button
              type="button"
              onClick={copyCode}
              aria-label="Copy coupon code"
              className="rounded-lg p-2 transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              style={{ background: tintOver(onBrand, 0.2) }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = tintOver(onBrand, 0.3);
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = tintOver(onBrand, 0.2);
              }}
            >
              <Copy className="h-4 w-4" />
            </button>
          )}
        </div>

        {data.program?.sharerRewardAmount > 0 && (
          <p className="mt-3 text-sm opacity-90">
            You earn{" "}
            <span className="font-bold">
              {inr(data.program.sharerRewardAmount)}
            </span>{" "}
            in wallet credit every time a friend you shared with completes their
            first order.
          </p>
        )}

        {data.program?.redeemerRewardAmount > 0 && (
          <p className="mt-1 text-xs opacity-80">
            They get {inr(data.program.redeemerRewardAmount)} in their wallet
            straight away.
          </p>
        )}

        {data.code && (
          <Button
            variant="secondary"
            className="mt-4 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={share}
            disabled={sharing}
          >
            {sharing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Share2 className="mr-2 h-4 w-4" />
            )}
            {sharing ? "Preparing…" : "Share your code"}
          </Button>
        )}
      </Card>

      {/* STATS */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">Friends</p>
          <p className="mt-0.5 text-xl font-bold">{stats.total || 0}</p>
        </div>

        <div className="rounded-xl border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">
            Rewarded
          </p>
          <p className="mt-0.5 text-xl font-bold text-green-600">
            {stats.credited || 0}
          </p>
        </div>

        <div className="rounded-xl border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">Earned</p>
          <p className="mt-0.5 text-xl font-bold">{inr(stats.earned || 0)}</p>
        </div>
      </div>

      {/* COUPON LIST */}
      {coupons.length === 0 ? (
        <Card className="p-8 text-center">
          <Users className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <p className="mt-3 text-sm text-muted-foreground">
            No coupons yet - share your code to get started.
          </p>
        </Card>
      ) : (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Your coupons</h2>

          <div className="divide-y">
            {couponRows.map((coupon) => (
              <div key={coupon.id} className="py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {coupon.redeemerName || "New customer"}
                    </p>

                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${ COUPON_STATUS_STYLES[coupon.status] || "bg-neutral-100 text-neutral-600" }`}
                    >
                      {COUPON_STATUS_LABELS[coupon.status] || coupon.status}
                    </span>
                  </div>

                  <div className="shrink-0 text-right text-xs">
                    {coupon.sharerCreditedAt ? (
                      <>
                        <p className="text-sm font-bold text-green-600">
                          +{inr(coupon.sharerRewardAmount)}
                        </p>
                        <p className="text-muted-foreground">to your wallet</p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">
                        {inr(coupon.sharerRewardAmount)} pending
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <AccountPager pagination={couponPagination} itemLabel="coupons" />
        </Card>
      )}

      {data.program?.minOrderValue > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          Your friend&apos;s first order must be at least{" "}
          {inr(data.program.minOrderValue)} for the reward to apply.
        </p>
      )}
    </div>
  );
}
