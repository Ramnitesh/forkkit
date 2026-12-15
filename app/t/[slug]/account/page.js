"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";

import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { ACCOUNT_TAB_EVENT } from "@/components/slug/common/storefront-nav";
import OrderSuccessBanner from "@/components/slug/common/order-success-banner";
import {
  captureCouponCode,
  clearPendingCouponCode,
  clearStoredOrderSuccess,
  getStoredCustomer,
  readPendingCouponCode,
  readStoredOrderSuccess,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";

import {
  PROFILE_TAB_KEY,
  VALID_TAB_KEYS,
  getAccountSectionLabel,
  LoginView,
  OrdersTab,
  WalletTab,
  MembershipTab,
  CouponsTab,
  AddressesTab,
  ProfileTab,
} from "@/components/slug/common/account-sections";

/* =========================================================
   SESSION

   The keys and the read/write helpers now live in
   `lib/auth/customer-session`. They used to be declared here, which meant the
   cart, the booking flow and the tenant chrome each imported them from a
   page module to stay in step -- one rename away from the three of them
   quietly holding different sessions for the same customer.

   Re-exported so a page that has not been updated yet keeps working - the
   booking flow in particular - and because this screen is where a session is
   earned in the first place.
   ========================================================= */

export {
  getStoredCustomer,
  captureCouponCode,
  readPendingCouponCode,
  clearPendingCouponCode,
};

export default function CustomerAccountPage() {
  const { slug } = useParams();

  const { primary, tint, template } = useTenantTheme();

  /*
   * The session is owned by the tenant layout, which is also what the avatar in
   * the corner reads. Signing in, signing out and refreshing the profile all go
   * through it so the header here and the chrome there cannot drift apart.
   */
  const { adoptSession } = useStorefrontSession();

  const [bootstrapped, setBootstrapped] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [tab, setTab] = useState("orders");

  /*
   * The confirmation for an order or booking placed in this browser, read once
   * on arrival.
   *
   * Null in the common case - the customer is not arriving straight from a
   * checkout - so the whole thing is a single storage read on mount rather
   * than anything that has to be kept in step. It is dropped from storage the
   * moment it is dismissed, because the order itself is on the server and
   * this only says it has not been acknowledged yet.
   */
  const [successPayload, setSuccessPayload] = useState(null);

  /*
   * Profile is opened from the menu sheet rather than a tab of its own, so
   * entering it has to remember where the customer came from -- otherwise
   * leaving the profile view would dump them back on Orders no matter which
   * section they had actually been reading.
   */
  const [returnTab, setReturnTab] = useState("orders");

  /*
   * Which slice of the order history the Orders tab is showing. Lifted out
   * of `OrdersTab` so the confirmation banner's "View all orders" can put
   * the list on the All tab, where the order just placed is guaranteed to
   * be - scrolling to a list that still says "recent" answered nothing.
   */
  const [ordersScope, setOrdersScope] = useState("recent");

  useEffect(() => {
    const stored = getStoredCustomer(slug);

    setCustomer(stored?.customer || null);

    setSuccessPayload(readStoredOrderSuccess(slug));

    setBootstrapped(true);
  }, [slug]);

  /*
   * The confirmation is a short-lived acknowledgement, not a permanent badge.
   * It goes away on its own a minute after the account page sees it, whether
   * the customer dismisses it or not; the order itself stays in the list.
   */
  useEffect(() => {
    if (!bootstrapped || !successPayload) return;

    const timer = window.setTimeout(() => {
      clearStoredOrderSuccess(slug);

      setSuccessPayload(null);
    }, 60 * 1000);

    return () => window.clearTimeout(timer);
  }, [bootstrapped, successPayload, slug]);

  /*
   * Honour ?tab= so the membership page's "View members" link lands on
   * the Membership tab instead of the default Orders list. Read from
   * window.location rather than useSearchParams to keep the page out of
   * the static-rendering bailout that hook requires.
   *
   * A freshly placed order outranks a deep link, though. Someone arriving here
   * from checkout wants to see what they just did, and the confirmation is only
   * on the Orders tab - honouring `?tab=wallet` over it would hide the very
   * message they came for.
   */
  useEffect(() => {
    if (!bootstrapped) return;

    if (successPayload) {
      setTab("orders");
      setReturnTab("orders");

      return;
    }

    const requested = new URLSearchParams(window.location.search).get("tab");

    if (requested && VALID_TAB_KEYS.includes(requested)) {
      setTab(requested);
    }
  }, [bootstrapped, successPayload]);

  /*
   * The menu sheet is global: it navigates to `?tab=` for every section, but
   * when the customer is already on this page a query-only change does not
   * remount it, so the effect above never re-runs. The sheet therefore also
   * dispatches this event, which lets the section switch in place. A return
   * target is only recorded for the browsable sections, so Profile's back
   * button still points at wherever the customer came from.
   */
  useEffect(() => {
    const onAccountTab = (event) => {
      const requested = event?.detail;

      if (!requested || !VALID_TAB_KEYS.includes(requested)) return;

      if (requested !== PROFILE_TAB_KEY) {
        setReturnTab(requested);
      }

      setTab(requested);
    };

    window.addEventListener(ACCOUNT_TAB_EVENT, onAccountTab);

    return () => window.removeEventListener(ACCOUNT_TAB_EVENT, onAccountTab);
  }, []);

  /*
   * Refresh profile (wallet / points may have changed since last visit).
   */
  const refreshProfile = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) return;

    try {
      const res = await fetch("/api/customer/me", {
        headers: customerAuthHeaders(slug, stored.token),
      });

      if (!res.ok) return;

      const data = await res.json();

      if (data.customer) {
        /*
         * Written through the shared session, not straight to storage. This
         * refresh is where the wallet and points figures get corrected after
         * an order, and the avatar in the corner is drawn from the same copy
         * - two writers to one key is how those two start disagreeing.
         */
        const withQr = { ...data.customer, qrCode: data.customerQr || null };

        adoptSession({ accessToken: stored.token, customer: withQr });

        setCustomer({ ...withQr, _slug: slug });
      }
    } catch {
      /* offline - keep cached copy */
    }
  }, [slug, adoptSession]);

  useEffect(() => {
    if (customer) {
      refreshProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id]);

  /*
   * Leaving the profile view returns to whichever browsable section the
   * customer was reading before opening it; the menu sheet records that
   * return target when it dispatches the account-tab event.
   */
  const toggleProfile = () => {
    if (tab === PROFILE_TAB_KEY) {
      setTab(returnTab);
      return;
    }

    setReturnTab(tab);
    setTab(PROFILE_TAB_KEY);
  };

  if (!bootstrapped) {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        style={{ background: tint }}
      >
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  const activeCustomer = customer ? { ...customer, _slug: slug } : null;

  return (
    <main className="min-h-screen pb-10" style={{ background: tint }}>
      <div className="mx-auto max-w-md px-4 py-6">
        {!customer ? (
          <LoginView
            slug={slug}
            onLoggedIn={(c) => setCustomer({ ...c, _slug: slug })}
          />
        ) : (
          <>
            {/* CONFIRMATION */}
            {/*
              Only ever shown to a signed-in customer, because only a signed-in
              customer can reach this page with something to confirm - a guest
              is verified at the submit button before an order is created, so by
              the time they land here they have an account and the order is
              already attached to it.
            */}
            {successPayload && tab === "orders" && (
              <OrderSuccessBanner
                payload={successPayload}
                primary={primary}
                onDismiss={() => {
                  clearStoredOrderSuccess(slug);

                  setSuccessPayload(null);
                }}
                onViewOrders={() => {
                  /*
                   * The Orders list is already mounted underneath this. Put
                   * it on the All tab first - the customer asked for "all
                   * orders", and an order old enough to fall outside Recent
                   * would otherwise stay hidden - then nudge it into view.
                   */
                  setOrdersScope("all");

                  document
                    .getElementById("account-orders-panel")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              />
            )}

            {/*
              The account sections are no longer listed here. The profile
              menu opening off the header's profile button is the one place a
              customer switches between them; the heading just names the
              section they are reading so the page still feels oriented.
            */}
            <h2 className="mb-3 text-sm font-bold">
              {getAccountSectionLabel(tab, template)}
            </h2>

            {/*
              A scroll anchor for the confirmation banner above. It is a
              wrapper rather than an id inside `OrdersTab` because that
              component returns four different shapes - loading, error, empty
              and list - and all four are the panel the banner is pointing at.
            */}
            <div id="account-orders-panel" className="scroll-mt-20">
              {tab === "orders" && (
                <OrdersTab
                  slug={slug}
                  scope={ordersScope}
                  onScopeChange={setOrdersScope}
                />
              )}
            </div>

            {tab === "wallet" && (
              <WalletTab customer={activeCustomer} slug={slug} />
            )}
            {tab === "membership" && <MembershipTab slug={slug} />}
            {tab === "coupons" && <CouponsTab slug={slug} />}
            {tab === "addresses" && activeCustomer && (
              <AddressesTab
                customer={activeCustomer}
                slug={slug}
                onSaved={setCustomer}
              />
            )}
            {tab === PROFILE_TAB_KEY && (
              <ProfileTab
                customer={activeCustomer}
                onSaved={setCustomer}
                onBack={toggleProfile}
                backLabel={getAccountSectionLabel(returnTab, template)}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
