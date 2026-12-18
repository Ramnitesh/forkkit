"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import StatusBadge from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { apiJson } from "@/lib/pos/api";

import { CashfreeOnboarding } from "./cashfree-onboarding";

const ENV_OPTIONS = [
  ["sandbox", "Sandbox (testing)"],
  ["production", "Production (live)"],
];

/*
 * Connect the business's own Cashfree account. Customers pay at checkout and
 * the money settles straight to that account. The secret is sent once, stored
 * encrypted on the server, and never shown again.
 */
export function CashfreeCard({ paymentSettings, isBusy, setOnline }) {
  const [summary, setSummary] = useState(null);
  const [appId, setAppId] = useState("");
  const [secret, setSecret] = useState("");
  const [environment, setEnvironment] = useState("sandbox");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;

    apiJson("/api/business/payments/cashfree")
      .then((data) => alive && setSummary(data))
      .catch(() => alive && setSummary({ connected: false }));

    return () => {
      alive = false;
    };
  }, []);

  const connected = Boolean(summary?.connected);

  async function connect() {
    setSaving(true);

    try {
      const data = await apiJson("/api/business/payments/cashfree", {
        method: "PUT",
        body: JSON.stringify({ appId, secret, environment }),
      });

      setSummary(data);
      setSecret("");
      setOnline({ connected: true });
      toast.success("Cashfree connected");
    } catch (e) {
      toast.error(e.message || "Could not connect Cashfree");
    } finally {
      setSaving(false);
    }
  }

  async function disconnect() {
    setSaving(true);

    try {
      await apiJson("/api/business/payments/cashfree", { method: "DELETE" });
      setSummary({ connected: false });
      setOnline({ connected: false, enabled: false });
      toast.success("Cashfree disconnected");
    } catch (e) {
      toast.error(e.message || "Could not disconnect Cashfree");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-4 shadow-none sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          {/* The Cashfree wordmark is white, so it needs a dark backdrop. */}
          <span className="rounded-md bg-neutral-800 px-2 py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://cashfreelogo.cashfree.com/cashfreepayments/logopng4x/Cashfree_Payments_Logo.png"
              alt="Cashfree Payments"
              className="h-5 w-auto"
            />
          </span>
          Online payments
        </h3>

        <StatusBadge tone={connected ? "success" : "neutral"}>
          {connected ? "Connected" : "Not connected"}
        </StatusBadge>
      </div>

      <p className="mt-1 text-xs text-muted-foreground">
        Accept cards, UPI and net banking at checkout, with payments confirmed
        automatically. Money goes straight to your own Cashfree account.
      </p>

      {summary?.encryptionReady === false && (
        <p className="mt-3 text-xs text-danger">
          Saving payment keys is not set up on this server yet.
        </p>
      )}

      {connected ? (
        <div className="mt-4 space-y-4 border-t pt-4">
          <div className="text-xs text-muted-foreground">
            App ID <span className="font-mono text-foreground">{summary.appId}</span>{" "}
            · {summary.environment === "production" ? "Production" : "Sandbox"}
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Label className="text-sm font-semibold">
                Accept online payments at checkout
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Remember to save settings after changing this.
              </p>
            </div>

            <Switch
              checked={paymentSettings.online.enabled}
              disabled={isBusy}
              onCheckedChange={(value) => setOnline({ enabled: value })}
            />
          </div>

          <Button variant="outline" size="sm" disabled={saving} onClick={disconnect}>
            Disconnect Cashfree
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-3 border-t pt-4">
          <CashfreeOnboarding />

          <p className="text-xs text-muted-foreground">
            Already have a Cashfree account? Paste the keys from your Cashfree
            dashboard (Developers → API Keys).
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="App ID" htmlFor="cf-app-id" required>
              <Input
                id="cf-app-id"
                value={appId}
                autoComplete="off"
                onChange={(e) => setAppId(e.target.value)}
              />
            </FormField>

            <FormField label="Secret key" htmlFor="cf-secret" required>
              <Input
                id="cf-secret"
                type="password"
                value={secret}
                autoComplete="off"
                onChange={(e) => setSecret(e.target.value)}
              />
            </FormField>
          </div>

          <SelectField
            label="Environment"
            value={environment}
            onChange={setEnvironment}
            options={ENV_OPTIONS}
            form
          />

          <Button
            size="sm"
            disabled={saving || appId.trim().length < 6 || secret.trim().length < 6}
            onClick={connect}
          >
            {saving ? "Checking keys…" : "Connect Cashfree"}
          </Button>
        </div>
      )}
    </Card>
  );
}
