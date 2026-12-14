"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  clearCustomerSession,
  getStoredCustomer,
  storeCustomerSession,
  moveStoredCustomerToken,
} from "@/lib/auth/customer-session";
import { mergeWishlistOnLogin } from "@/lib/storefront/wishlist-store";

import ProductDetailSheet from "./product-detail-sheet";
import SoftLoginSheet from "./soft-login-sheet";

/**
 * One session for the whole tenant subtree.
 *
 * Three surfaces need to agree on who the customer is, and two of them have to
 * be able to *change* it from anywhere:
 *
 *   - the chrome in the corner shows their initial,
 *   - the booking flow and the checkout gate on an unverified visitor,
 *   - every product card opens the detail sheet from several directory levels
 *     deep, none of which is a parent of the others.
 *
 * So the state lives here, mounted once by the tenant layout, and the two
 * sheets it owns are mounted with it. Callers reach it through
 * `useStorefrontSession()` instead of drilling props through `TemplateRenderer`
 * and its templates.
 */

const StorefrontSessionContext = createContext(null);

export function StorefrontSessionProvider({ slug, children }) {
  /*
   * The verified session: `{ token, customer }`, or null.
   *
   * Loaded in an effect rather than in the state initializer on purpose. This
   * component renders on the server too, where `getStoredCustomer` returns
   * null, so an initializer would bake "logged out" into the server HTML and
   * paint a signed-out avatar that the client then has to correct. The effect
   * starts logged out and upgrades after mount, which is also what every
   * consumer did before this existed.
   */
  const [session, setSession] = useState(null);

  /* Which product the detail sheet is showing. `{ productId, catIcon }`. */
  const [product, setProduct] = useState(null);

  /*
   * The soft-login request: `{ initialPhone, reason, onVerified }`.
   *
   * Held as state including the callback because the flow is "gate, then carry
   * on": the page that asked for verification is the only thing that knows
   * what to do with the token it gets back.
   */
  const [login, setLogin] = useState(null);

  useEffect(() => {
    setSession(getStoredCustomer(slug));
    moveStoredCustomerToken(slug).then((signedOut) => {
      if (signedOut) setSession(null);
    });

    /* A slug change is a different store, so any sheet left open for the
       previous one has to go rather than sit there naming another business. */
    setProduct(null);
    setLogin(null);
  }, [slug]);

  /*
   * Adopt a session that has just been verified.
   *
   * Persisting and updating state in one place is the whole point: the cart,
   * the booking flow and the account screen all used to write localStorage
   * themselves and then separately hope the others noticed.
   */
  const adoptSession = useCallback(
    ({ accessToken, customer }) => {
      const next = storeCustomerSession(slug, { accessToken, customer });

      setSession(next || { token: accessToken, customer });

      /*
       * Fold a guest wishlist into the account the moment a session is adopted,
       * so items hearted before sign-in are not stranded in localStorage. The
       * merge is a no-op when the customer is not signed in.
       */
      mergeWishlistOnLogin(slug).catch(() => {});

      return next || { token: accessToken, customer };
    },
    [slug],
  );

  const signOut = useCallback(() => {
    clearCustomerSession(slug);

    setSession(null);
  }, [slug]);

  /* =======================================================
     PRODUCT DETAIL SHEET
     ======================================================= */

  const openProduct = useCallback((next) => {
    if (!next?.productId) return;

    setProduct({ productId: next.productId, catIcon: next.catIcon || null });
  }, []);

  const closeProduct = useCallback(() => setProduct(null), []);

  /* =======================================================
     SOFT LOGIN
     ======================================================= */

  const openSoftLogin = useCallback((request = {}) => {
    setLogin({
      initialPhone: request.initialPhone || "",
      reason: request.reason || "",
      onVerified: request.onVerified || null,
    });
  }, []);

  const closeSoftLogin = useCallback(() => setLogin(null), []);

  const value = useMemo(
    () => ({
      session,
      adoptSession,
      signOut,
      openProduct,
      closeProduct,
      openSoftLogin,
      closeSoftLogin,
    }),
    [
      session,
      adoptSession,
      signOut,
      openProduct,
      closeProduct,
      openSoftLogin,
      closeSoftLogin,
    ],
  );

  return (
    <StorefrontSessionContext.Provider value={value}>
      {children}

      <ProductDetailSheet
        slug={slug}
        product={product}
        onOpenChange={(open) => {
          if (!open) closeProduct();
        }}
      />

      <SoftLoginSheet
        slug={slug}
        request={login}
        onOpenChange={(open) => {
          if (!open) closeSoftLogin();
        }}
        onAdoptSession={adoptSession}
      />
    </StorefrontSessionContext.Provider>
  );
}

/**
 * Safe to call anywhere: a component rendered outside the tenant layout gets
 * null rather than throwing, the same way `useTenantTheme` behaves.
 */
export function useStorefrontSession() {
  return (
    useContext(StorefrontSessionContext) || {
      session: null,
      adoptSession: () => null,
      signOut: () => {},
      openProduct: () => {},
      closeProduct: () => {},
      openSoftLogin: () => {},
      closeSoftLogin: () => {},
    }
  );
}
