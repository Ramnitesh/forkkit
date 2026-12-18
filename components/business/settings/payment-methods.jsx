"use client";

import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { QR_SCAN_MINIMUM } from "@/lib/payments/payment-settings";
import { Required } from "./settings-fields";

export function PaymentMethods({
  paymentSettings,
  isBusy,
  setCod,
  setUpi,
  setOnline,
  upiIdMissing,
  upiIdInvalid,
  t,
  uploading,
  uploadImage,
}) {
  return (
    <section>
      <h3 className="text-sm font-semibold">Payment methods</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Set the options customers can use at checkout.
      </p>

      <div className="mt-3 space-y-3">
        <Card className="p-3.5 shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Label className="text-sm font-semibold">
                Cash on delivery
              </Label>

              <p className="mt-1 text-xs text-muted-foreground">
                Accept cash on delivery or pickup.
              </p>
            </div>

            <Switch
              checked={paymentSettings.cod.enabled}
              disabled={isBusy}
              onCheckedChange={(value) => setCod({ enabled: value })}
            />
          </div>

          {paymentSettings.cod.enabled && (
            <div className="mt-3 border-t pt-3">
              <Label className="text-xs">
                COD message to customers (optional)
              </Label>

              <Input
                className="mt-1.5 h-9"
                maxLength={240}
                disabled={isBusy}
                value={paymentSettings.cod.note}
                onChange={(e) => setCod({ note: e.target.value })}
                placeholder="e.g. Please keep exact change ready"
              />

              <p className="mt-1 text-[11px] text-muted-foreground">
                Shown next to the cash option at checkout.
              </p>
            </div>
          )}
        </Card>

        <Card className="p-3.5 shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Label className="text-sm font-semibold">
                UPI payments
              </Label>

              <p className="mt-1 text-xs text-muted-foreground">
                Customers pay directly to your UPI ID.
              </p>
            </div>

            <Switch
              checked={paymentSettings.upi.enabled}
              disabled={isBusy}
              onCheckedChange={(value) => {
                setUpi({ enabled: value });

                if (!value && !paymentSettings.online.connected) {
                  setOnline({ enabled: false });
                }
              }}
            />
          </div>

          {paymentSettings.upi.enabled && (
            <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2">
              <div className="min-w-0">
                <Label className="text-xs">
                  UPI ID <Required />
                </Label>

                <Input
                  className={`mt-1.5 h-9 ${
                    upiIdMissing || upiIdInvalid
                      ? "border-red-500 focus-visible:ring-red-500"
                      : ""
                  }`}
                  maxLength={120}
                  disabled={isBusy}
                  aria-invalid={upiIdMissing || upiIdInvalid}
                  value={paymentSettings.upi.id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setUpi({ id: nextId });

                    if (!nextId.trim() && !paymentSettings.online.connected) {
                      setOnline({ enabled: false });
                    }
                  }}
                  placeholder="yourname@bank"
                />

                {upiIdMissing ? (
                  <p className="mt-1 text-[11px] text-red-600">
                    UPI ID is required.
                  </p>
                ) : upiIdInvalid ? (
                  <p className="mt-1 text-[11px] text-red-600">
                    Use the name@bank format.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    e.g. 9876543210@okhdfcbank
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <Label className="text-xs">Payee name (optional)</Label>

                <Input
                  className="mt-1.5 h-9"
                  maxLength={80}
                  disabled={isBusy}
                  value={paymentSettings.upi.name}
                  onChange={(e) => setUpi({ name: e.target.value })}
                  placeholder={t?.name || "Your business name"}
                />

                <p className="mt-1 text-[11px] text-muted-foreground">
                  Shown in the customer&apos;s UPI app.
                </p>
              </div>

              {/* BUSINESS UPI QR */}

              <div className="min-w-0 sm:col-span-2">
                <Label className="text-xs">
                  Business UPI QR code (optional)
                </Label>

                <div className="mt-1.5 flex flex-col gap-3 rounded-xl border bg-muted p-3 sm:flex-row">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-card">
                    {paymentSettings.upi.qr ? (
                      <img
                        src={paymentSettings.upi.qr}
                        alt="Business UPI QR code"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        No QR
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <Input
                      type="file"
                      accept="image/*"
                      disabled={isBusy || uploading === "upiQr"}
                      onChange={(e) => uploadImage(e, "upiQr")}
                    />

                    <Input
                      value={paymentSettings.upi.qr || ""}
                      maxLength={500}
                      disabled={isBusy}
                      onChange={(e) => setUpi({ qr: e.target.value })}
                      placeholder="Paste QR code image URL"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {uploading === "upiQr" ? (
                        <p className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Uploading QR code...
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          PNG or JPG of your UPI QR (up to 5 MB).
                        </p>
                      )}

                      {paymentSettings.upi.qr ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => setUpi({ qr: "" })}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>

                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Optional. Shown as a &quot;Pay by Scan&quot; option on
                  the order checkout page for orders above ₹
                  {QR_SCAN_MINIMUM.toLocaleString("en-IN")}.
                </p>
              </div>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
