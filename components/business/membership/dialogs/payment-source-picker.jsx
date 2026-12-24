"use client";

import { Wallet } from "lucide-react";

import { Label } from "@/components/ui/label";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

const SOURCES = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
];

/** The API fields for a picked source: wallet pays from the customer's wallet, the rest are counter payments. */
export function sourceFields(source, walletEnabled = true) {
  if (source === "wallet" && walletEnabled) return { paymentType: "wallet", paymentMethod: undefined };

  return { paymentType: "manual", paymentMethod: source === "wallet" ? "cash" : source };
}

/* The initial pick for a member being renewed: how they paid before, else cash. */
export function initialSource(paymentType) {
  return paymentType === "wallet" ? "wallet" : "cash";
}

/* How the money is received: Cash / UPI / Card at the counter, or from the customer's wallet. */
export default function PaymentSourcePicker({ value, onChange, label = "Payment source" }) {
  const walletEnabled = useWalletEnabled();
  const options = walletEnabled ? [...SOURCES, ["wallet", "Wallet"]] : SOURCES;

  return (
    <div>
      <Label>{label}</Label>
      <div className={`mt-1 grid gap-2 ${walletEnabled ? "grid-cols-4" : "grid-cols-3"}`}>
        {options.map(([key, text]) => (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            className={`rounded-xl border px-2 py-2 text-sm font-medium ${value === key ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}
          >
            {key === "wallet" && <Wallet className="mr-1 inline h-3.5 w-3.5" />}
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
