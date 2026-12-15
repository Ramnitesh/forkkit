import { toast } from "sonner";
import { FEATURES } from "@/lib/business/modules";
import { useTenantStore } from "@/lib/business/tenant-store";
import { turnsOnWithoutPayment } from "./feature-utils";

/* Free features being turned on, so a double click sends one request. */
const adding = new Set();

/* Coupon, selection, payment and turning a feature off. */
export function createFeatureActions({
  couponCode,
  setCoupon,
  selected,
  setFormError,
  setCouponLoading,
  byKey,
  setSelected,
  setSubmitting,
  setCouponCode,
  setFeatureTab,
  load,
  closeCheckout,
  confirm,
  setBusyKey,
  closeManage,
  setCelebration,
}) {
  /* =====================================================
     COUPON CODE

     Priced server-side against the cart as it stands now, exactly
     like the plan checkout does against a plan.
  ===================================================== */

  async function applyCouponCode() {
    const code = couponCode.trim();

    if (!code) {
      setCoupon(null);
      return;
    }

    if (!selected.length) {
      setFormError("Choose at least one feature before applying a code.");
      return;
    }

    setCouponLoading(true);
    setFormError("");

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/features?action=validate-coupon&code=${encodeURIComponent(code)}&featureKeys=${encodeURIComponent(selected.join(","))}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Invalid coupon code.");

      setCoupon(payload.discount);
    } catch (error) {
      setCoupon(null);
      setFormError(error.message);
      toast.error(error.message);
    } finally {
      setCouponLoading(false);
    }
  }

  /*
   * Prerequisites, read from the same catalog the server enforces
   * (lib/business/modules.js `requires`, mirrored in lib/growth/features.js
   * getMissingPrerequisites). Two directions:
   *
   *   adding    a feature whose prerequisite is neither active nor in
   *             the cart yet - refused with a message naming it;
   *   removing  a prerequisite that something in the cart needs -
   *             refused, so the cart can't be left self-contradictory.
   *
   * Both are UX only. lib/growth/features.js is the real gate, on activation and
   * on request submission; this just stops the owner building a cart that
   * is guaranteed to bounce.
   */
  function prerequisiteFor(key) {
    return FEATURES[key]?.requires || null;
  }

  /* The sidebar is built from the business's enabled modules. */
  async function refreshTenant(token) {
    const res = await fetch("/api/business/me", {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) return;

    const payload = await res.json();

    if (payload.tenant) useTenantStore.getState().setTenant(payload.tenant);
  }

  async function addFree(feature) {
    if (adding.has(feature.key)) return;

    adding.add(feature.key);
    setBusyKey(feature.key);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/features", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "add-free-feature",
          featureKey: feature.key,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Could not turn it on");

      toast.success(`${feature.label} turned on`);

      await load();
      await refreshTenant(token);
    } catch (error) {
      toast.error(error.message);
    } finally {
      adding.delete(feature.key);
      setBusyKey("");
    }
  }

  function toggleSelect(key) {
    setFormError("");

    const required = prerequisiteFor(key);

    const isInCart = selected.includes(key);

    if (!isInCart && required) {
      const satisfied =
        selected.includes(required) || byKey[required]?.state === "active";

      if (!satisfied) {
        toast.error(
          `${byKey[key]?.label || key} needs ${
            FEATURES[required]?.label || required
          } first - add it to continue.`,
        );

        return;
      }
    }

    if (isInCart) {
      const dependent = selected.find(
        (item) => item !== key && prerequisiteFor(item) === key,
      );

      if (dependent) {
        toast.error(
          `${FEATURES[dependent]?.label || dependent} needs ${
            FEATURES[key]?.label || key
          } - remove it first.`,
        );

        return;
      }
    }

    if (!isInCart && byKey[key] && turnsOnWithoutPayment(byKey[key], byKey)) {
      addFree(byKey[key]);
      return;
    }

    setSelected((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  /*
   * Called by CashfreePayment only after the order has been verified as PAID
   * against Cashfree's API. The Cashfree order / payment id becomes the payment
   * reference on the feature request so an admin can match it during review.
   */
  async function handleCashfreeSuccess({ orderId }) {
    if (!selected.length) {
      setFormError("Choose at least one feature.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/features", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "request-feature",
          featureKeys: selected,
          /* The server confirms this order with Cashfree and approves it. */
          cashfreeOrderId: orderId,
          couponCode: couponCode.trim(),
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Could not submit payment");

      const count = `${selected.length} feature${selected.length === 1 ? "" : "s"}`;

      if (payload.approved) {
        /* Paid and already switched on: celebrate instead of a passing toast. */
        setCelebration?.({
          features: selected.map((key) => byKey[key]?.label || key),
          amount: Number(payload.request?.amount) || 0,
        });
      } else {
        toast.success(`Payment confirmed for ${count} - waiting for activation`);
      }

      setSelected([]);
      setCouponCode("");
      setCoupon(null);
      setFeatureTab(payload.approved ? "manage" : "awaiting");
      await load();
      closeCheckout();
    } catch (error) {
      setFormError(error.message);
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function deactivate(feature) {
    if (
      !(await confirm({
        title: `Turn off ${feature.label}?`,
        message:
          "Your data is kept safe and you can pay to bring it back anytime.",
        confirmText: "Turn off",
      }))
    ) {
      return;
    }

    setBusyKey(feature.key);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/features", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "deactivate-feature",
          featureKey: feature.key,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(`${feature.label} turned off`);

      closeManage();

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyKey("");
    }
  }

  return { applyCouponCode, toggleSelect, handleCashfreeSuccess, deactivate };
}
