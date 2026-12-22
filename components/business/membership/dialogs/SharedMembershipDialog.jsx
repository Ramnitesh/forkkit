"use client";

import { useState } from "react";
import { Trash2, Wallet } from "lucide-react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";

import { inr } from "../utils";
import SelectField from "@/components/common/select-field";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

export default function SharedMembershipDialog({
  open,
  onClose,
  saving,
  plans = [],
  groups = [],
  customers = [],
  initialPlanId = "",
  onSubmit,
  /* { runId, name, members } - renewing a term, prefilled and editable. */
  renewing = null,
}) {
  const walletEnabled = useWalletEnabled();
  const [planId, setPlanId] = useState(initialPlanId || "");
  const [groupId, setGroupId] = useState("");
  const [groupName, setGroupName] = useState("");
  const [contributions, setContributions] = useState(() =>
    (renewing?.members || []).map((member) => ({
      customerId: member.customerId,
      name: member.customerName || member.customerPhone,
      phone: member.customerPhone,
      amount: String(member.amountPaid || ""),
      paymentType: member.paymentType === "wallet" ? "wallet" : "manual",
    })),
  );
  const [search, setSearch] = useState("");

  if (!open) return null;

  const filtered = customers.filter((customer) => {
    if (contributions.some((c) => c.customerId === customer.id)) return true;

    if (!search.trim()) return true;

    const q = search.toLowerCase();

    return (
      String(customer.name || "")
        .toLowerCase()
        .includes(q) || String(customer.phone || "").includes(q)
    );
  });

  function toggleContribution(customer) {
    setContributions((current) => {
      const existing = current.find((c) => c.customerId === customer.id);

      if (existing) {
        return current.filter((c) => c.customerId !== customer.id);
      }

      return [
        ...current,
        {
          customerId: customer.id,
          name: customer.name || customer.phone,
          phone: customer.phone,
          amount: "",
          paymentType: "manual",
        },
      ];
    });
  }

  function patchContribution(customerId, patch) {
    setContributions((current) =>
      current.map((c) => (c.customerId === customerId ? { ...c, ...patch } : c)),
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit?.({
      planId,
      contributions: walletEnabled ? contributions : contributions.map((c) => ({ ...c, paymentType: "manual" })),
      groupId,
      groupName: groupName.trim(),
      renewRunId: renewing?.runId,
    });
  }

  const funded = contributions.reduce(
    (sum, c) => sum + Math.max(0, Number(c.amount || 0)),
    0,
  );

  const plan = plans.find((p) => p.id === planId);
  const price = Number(plan?.price || 0);
  const over = price > 0 && funded > price;

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-lg"
      title={renewing ? `Renew ${renewing.name}` : "New shared membership"}
      description="One plan funded by several customers - each chips in their own amount and uses their own balance."
      saveType="submit"
      formId="membership-shared-form"
      saving={saving}
      saveLabel={renewing ? "Renew shared membership" : "Create shared membership"}
    >
      <AsyncSubmitForm
        id="membership-shared-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <SelectField form label="Plan *" value={planId} onChange={setPlanId} options={[["", "Select a plan..."], ...plans.map((plan) => [plan.id, `${plan.name} - ${inr(plan.price)}`])]} />

        {renewing ? (
          <p className="text-xs text-muted-foreground">
            The new term starts when the current one ends.
          </p>
        ) : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            form
            label="Existing group (optional)"
            value={groupId}
            onChange={(next) => {
              setGroupId(next);
              if (next) setGroupName("");
            }}
            options={[["", "No group"], ...groups.map((group) => [group.id, group.name])]}
          />
          <div>
            <Label>{groupId ? "Or new group name" : "New group name (optional)"}</Label>
            <Input
              value={groupName}
              onChange={(event) => {
                setGroupName(event.target.value);
                if (event.target.value) setGroupId("");
              }}
              placeholder={groupId ? "Family / Corporate" : "Left blank, a name like GRP-FAMILY-0007 is made"}
            />
          </div>
        </div>}

        <div>
          <Label>Contributors</Label>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customers..."
            className="mb-2"
          />
          <div className="max-h-40 divide-y overflow-y-auto rounded-xl border">
            {filtered.map((customer) => {
              const picked = contributions.some(
                (c) => c.customerId === customer.id,
              );

              return (
                <label
                  key={customer.id}
                  className="flex cursor-pointer items-center gap-3 p-2.5 text-sm hover:bg-neutral-50"
                >
                  <input
                    type="checkbox"
                    checked={picked}
                    onChange={() => toggleContribution(customer)}
                  />
                  <ProfileCircle
                    name={customer.name}
                    phone={customer.phone}
                    className="h-7 w-7 text-[10px]"
                  />
                  <span className="flex-1 truncate">
                    {customer.name || customer.phone}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {customer.phone}
                  </span>
                </label>
              );
            })}
            {!filtered.length && (
              <p className="p-3 text-sm text-muted-foreground">
                No customers found.
              </p>
            )}
          </div>
        </div>

        {contributions.length > 0 && (
          <div>
            <Label>Shares</Label>
            <div className="mt-1 space-y-2">
              {contributions.map((contribution) => (
                <div
                  key={contribution.customerId}
                  className="rounded-xl border p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <ProfileCircle
                        name={contribution.name}
                        phone={contribution.phone}
                        className="h-7 w-7 text-[10px]"
                      />
                      <p className="truncate text-sm font-medium">
                        {contribution.name}
                      </p>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setContributions((current) =>
                          current.filter(
                            (c) => c.customerId !== contribution.customerId,
                          ),
                        )
                      }
                      className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      placeholder="Amount ₹"
                      value={contribution.amount}
                      onChange={(event) =>
                        patchContribution(contribution.customerId, {
                          amount: event.target.value,
                        })
                      }
                    />
                    {walletEnabled && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          patchContribution(contribution.customerId, {
                            paymentType: "manual",
                          })
                        }
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium ${contribution.paymentType === "manual" ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
                      >
                        Cash/UPI
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patchContribution(contribution.customerId, {
                            paymentType: "wallet",
                          })
                        }
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium ${contribution.paymentType === "wallet" ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
                      >
                        <Wallet className="mr-1 inline h-3 w-3" />
                        Wallet
                      </button>
                    </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          className={`rounded-xl px-3 py-2 text-sm ${over ? "bg-red-50 text-red-700" : "bg-neutral-50 text-muted-foreground"}`}
        >
          Funded {inr(funded)}
          {price > 0 ? ` of ${inr(price)}` : ""}
          {over
            ? " - contributions exceed the plan price"
            : price > 0 && plan && funded === price
              ? " - fully funded"
              : price > 0 && funded > 0
                ? " - partial funding (top ups allowed)"
                : ""}
        </div>
      </AsyncSubmitForm>
    </Modal>
  );
}
