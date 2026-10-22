"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { partnerApi, getStoredPartner } from "@/components/partner/partnerApi";

export default function PartnerSettingsPage() {
  const [account, setAccount] = useState(getStoredPartner());
  const [method, setMethod] = useState("upi");
  const [details, setDetails] = useState({ upiId: "", accountName: "", accountNumber: "", ifsc: "" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const data = await partnerApi("me");

        setAccount(data.account);
        setMethod(data.account.payoutMethod || "upi");
        setDetails((prev) => ({ ...prev, ...(data.account.payoutDetails || {}) }));
      } catch (err) {
        setError(err?.message || "Unable to load your settings.");
      }
    })();
  }, []);

  const save = async (event) => {
    event.preventDefault();

    setSaving(true);
    setNotice("");
    setError("");

    try {
      await partnerApi("settings", {
        method: "PUT",
        body: { payoutMethod: method, payoutDetails: details },
      });

      setNotice("Payout details saved.");
    } catch (err) {
      setError(err?.message || "Could not save your payout details.");
    } finally {
      setSaving(false);
    }
  };

  const update = (key, value) => setDetails((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Settings</h1>

        <p className="text-sm text-slate-500">Your account and payout details.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Name</div>
            <div className="mt-1 font-medium text-slate-900">{account?.name || "-"}</div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Phone</div>
            <div className="mt-1 font-medium text-slate-900">{account?.phone || "-"}</div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500">Referral code</div>
            <div className="mt-1 font-mono font-medium text-emerald-700">
              {account?.referralCode || "-"}
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={save} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Payout details</h2>

        <div className="flex gap-2">
          {["upi", "bank"].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMethod(option)}
              className={`rounded-lg px-4 py-2 text-sm font-medium capitalize ring-1 ${
                method === option
                  ? "bg-emerald-600 text-white ring-emerald-600"
                  : "bg-white text-slate-600 ring-slate-300"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        {method === "upi" ? (
          <div>
            <label className="text-sm font-medium text-slate-700">UPI ID</label>
            <input
              value={details.upiId || ""}
              onChange={(e) => update("upiId", e.target.value)}
              placeholder="name@bank"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="text-sm font-medium text-slate-700">Account holder</label>
              <input
                value={details.accountName || ""}
                onChange={(e) => update("accountName", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">Account number</label>
              <input
                value={details.accountNumber || ""}
                onChange={(e) => update("accountNumber", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">IFSC</label>
              <input
                value={details.ifsc || ""}
                onChange={(e) => update("ifsc", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {notice ? (
          <div className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{notice}</div>
        ) : null}

        {error ? (
          <div className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>
        ) : null}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save details
        </button>
      </form>
    </div>
  );
}
