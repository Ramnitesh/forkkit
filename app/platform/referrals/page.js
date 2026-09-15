"use client";

import { useCallback, useEffect, useState } from "react";
import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import { platformApi } from "@/components/platform/ui/platformApi";

const initialForm = {
  code: "",
  discountType: "percent",
  discountValue: "",
  maxUses: "",
  expiresAt: "",
};

export default function ReferralCodesPage() {
  const [codes, setCodes] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadCodes = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await platformApi("referral-codes");
      setCodes(data.referralCodes || []);
    } catch (err) {
      setError(err?.message || "Unable to load referral codes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCodes();
  }, [loadCodes]);

  async function createCode(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      await platformApi(null, {
        method: "POST",
        body: {
          action: "create-referral-code",
          ...form,
          expiresAt: form.expiresAt
            ? new Date(form.expiresAt).toISOString()
            : "",
        },
      });
      setForm(initialForm);
      await loadCodes();
    } catch (err) {
      setError(err?.message || "Unable to create referral code.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCode(code) {
    try {
      await platformApi(null, {
        method: "POST",
        body: {
          action: "toggle-referral-code",
          id: code.id,
          active: !code.active,
        },
      });
      await loadCodes();
    } catch (err) {
      setError(err?.message || "Unable to update referral code.");
    }
  }

  if (loading) return <LoadingState cards={3} />;

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Referral Codes"
        description="Create instant discounts for subscription checkout"
        onRefresh={loadCodes}
        refreshing={loading}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_1fr]">
        <form
          onSubmit={createCode}
          className="rounded-xl border bg-card p-5 shadow-sm"
        >
          <h2 className="text-lg font-semibold">Create code</h2>
          <div className="mt-4 space-y-3">
            <input
              required
              value={form.code}
              onChange={(e) =>
                setForm({ ...form, code: e.target.value.toUpperCase() })
              }
              placeholder="WELCOME20"
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
            <select
              value={form.discountType}
              onChange={(e) =>
                setForm({ ...form, discountType: e.target.value })
              }
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            >
              <option value="percent">Percentage discount</option>
              <option value="fixed">Fixed INR discount</option>
            </select>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={form.discountValue}
              onChange={(e) =>
                setForm({ ...form, discountValue: e.target.value })
              }
              placeholder="Discount value"
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
            <input
              type="number"
              min="1"
              step="1"
              value={form.maxUses}
              onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
              placeholder="Max uses (optional)"
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
            <input
              type="datetime-local"
              value={form.expiresAt}
              onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
            <button
              disabled={saving}
              className="h-10 w-full rounded-md bg-foreground text-sm font-semibold text-background disabled:opacity-50"
            >
              {saving ? "Creating..." : "Create referral code"}
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="border-b px-5 py-4 font-semibold">
            Active and previous codes
          </div>
          <div className="divide-y">
            {codes.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                No referral codes yet.
              </p>
            ) : (
              codes.map((code) => (
                <div
                  key={code.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div>
                    <div className="font-semibold">{code.code}</div>
                    <div className="text-sm text-muted-foreground">
                      {code.discountType === "percent"
                        ? `${code.discountValue}% off`
                        : `₹${code.discountValue} off`}{" "}
                      · {code.usedCount}
                      {code.maxUses ? `/${code.maxUses}` : ""} used
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCode(code)}
                    className="rounded-md border px-3 py-1.5 text-sm font-medium"
                  >
                    {code.active ? "Deactivate" : "Activate"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
