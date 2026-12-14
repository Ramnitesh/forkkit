"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import ErrorAlert from "@/components/common/error-alert";
import FilterChips from "@/components/common/filter-chips";
import FormField from "@/components/common/form-field";
import PageHeader from "@/components/common/page-header";
import { partnerApi, getStoredPartner } from "@/components/partner/partnerApi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";

export default function PartnerSettingsPage() {
  const [account, setAccount] = useState(getStoredPartner());
  const [method, setMethod] = useState("upi");
  const [details, setDetails] = useState({ upiId: "", accountName: "", accountNumber: "", ifsc: "" });
  const [saving, setSaving] = useState(false);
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
    setError("");

    try {
      await partnerApi("settings", {
        method: "PUT",
        body: { payoutMethod: method, payoutDetails: details },
      });

      toast.success("Payout details saved.");
    } catch (err) {
      setError(err?.message || "Could not save your payout details.");
    } finally {
      setSaving(false);
    }
  };

  const update = (key, value) => setDetails((prev) => ({ ...prev, [key]: value }));

  const field = (key, label, props) => (
    <FormField label={label} htmlFor={`payout-${key}`}>
      <Input id={`payout-${key}`} value={details[key] || ""} onChange={(e) => update(key, e.target.value)} {...props} />
    </FormField>
  );

  return (
    <div>
      <PageHeader title="Settings" description="Your account and payout details." />

      <Card className="mb-4 grid gap-4 p-4 shadow-none sm:grid-cols-3 sm:p-5">
        {[
          ["Name", account?.name],
          ["Phone", account?.phone],
          ["Referral code", account?.referralCode],
        ].map(([label, value]) => (
          <div key={label}>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
            <div className="mt-1 font-medium text-foreground">{value || "-"}</div>
          </div>
        ))}
      </Card>

      <Card className="p-4 shadow-none sm:p-5">
        <AsyncSubmitForm onSubmit={save} className="space-y-4">
          <h2 className="font-semibold text-foreground">Payout details</h2>

          <FilterChips
            label="Payout method"
            value={method}
            onChange={setMethod}
            options={[["upi", "UPI"], ["bank", "Bank"]]}
          />

          {method === "upi" ? (
            field("upiId", "UPI ID", { placeholder: "name@bank" })
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              {field("accountName", "Account holder")}
              {field("accountNumber", "Account number")}
              {field("ifsc", "IFSC")}
            </div>
          )}

          <ErrorAlert>{error}</ErrorAlert>

          <Button type="submit" disabled={saving}>
            Save details
          </Button>
        </AsyncSubmitForm>
      </Card>
    </div>
  );
}
