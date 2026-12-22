"use client";

import { useState } from "react";
import { Download, Loader2, Trash2, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Modal from "@/components/ui/modal";
import { ImportProgress } from "@/components/common/import-progress";
import { ImportReviewList } from "@/components/common/import-review-list";
import { MAX_FILE_ROWS } from "@/lib/core/chunked-import";
import { membershipMoney, parseAmountPaid, planKey, rowPhone } from "@/lib/growth/membership-import/rows.mjs";
import { ACCEPTED_FILES } from "@/lib/business/customer-import/sheet";

import { useMembershipImport } from "./use-membership-import";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

function downloadTemplate() {
  import("xlsx").then((XLSX) => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["plan", "name", "phone", "balance", "discountPercent"],
      ["Gold", "Asha Verma", "9876543210", "", 10],
      ["", "Ravi Shah", "9123456780", 500, 15],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, "Members");
    XLSX.writeFile(workbook, "membership-import-template.xlsx");
  });
}

/* "12 Mar 2024, 2:30 pm", or just the date when the file gave no time. */
const formatDate = (value) => {
  const [day, time] = value.split("T");
  const date = new Date(`${day}T${time || "00:00"}`);
  const label = date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  return time ? `${label}, ${date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}` : label;
};

const money = (value) => `${Number(value) < 0 ? "-" : ""}₹${Math.abs(Number(value)).toLocaleString("en-IN")}`;

const amountLabel = (amount) => (amount === "" ? "Full plan" : money(parseAmountPaid(amount)));

/* Plans a removed plan's members can move to: the store's plans and the other new plans in the file. */
function moveChoices(plan, planList, plans) {
  const fromStore = plans.map((item) => ({ value: `id:${item.id}`, label: item.name, target: { id: item.id, name: item.name } }));
  const fromFile = planList.filter((item) => !item.existing && item.key !== plan.key).map((item) => ({ value: `new:${item.key}`, label: `${item.name} (new)`, target: { name: item.name } }));
  return [...fromStore, ...fromFile];
}

/* Remove a duplicate plan. When members are linked to it, they must be moved to a plan the owner picks first. */
function RemovePlan({ plan, members, choices, mergePlan }) {
  const [open, setOpen] = useState(false);
  const suggested = plan.duplicateOf.id ? `id:${plan.duplicateOf.id}` : choices.find((item) => item.label.startsWith(plan.duplicateOf.name))?.value;
  const [picked, setPicked] = useState(suggested || "");

  if (!members) {
    return (
      <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => mergePlan(plan)} aria-label={`Remove ${plan.name}`}>
        <X className="mr-1 h-3.5 w-3.5" />
        Remove
      </Button>
    );
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => setOpen(true)} aria-label={`Remove ${plan.name}, move ${members} members first`}>
        <X className="mr-1 h-3.5 w-3.5" />
        Remove
      </Button>
    );
  }

  const target = choices.find((item) => item.value === picked)?.target;

  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end">
      <label className="block min-w-0">
        <span className="mb-1 block text-[11px] font-medium text-muted-foreground">Move {members} {members === 1 ? "member" : "members"} to</span>
        <select className={selectClass} value={picked} onChange={(event) => setPicked(event.target.value)}>
          <option value="">Choose a plan</option>
          {choices.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <Button type="button" size="sm" disabled={!target} onClick={() => mergePlan(plan, target)}>Move and remove</Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
    </div>
  );
}

/* The plans named in the file: ones the store has, and new ones the owner can rename, price, or remove as duplicates. */
function PlanReview({ planList, memberCounts, plans, changeSpec, renamePlan, mergePlan }) {
  const field = (plan, name, label) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-medium text-muted-foreground">{label}</span>
      <Input className="h-9" inputMode="decimal" value={plan.spec[name]} onChange={(event) => changeSpec(plan.key, { [name]: event.target.value })} />
    </label>
  );

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">Plans in this file</h3>
      <ul className="space-y-2">
        {planList.map((plan, index) => (
          <li key={index} className="rounded-xl border border-border p-3">
            {plan.existing ? (
              <p className="text-sm font-medium text-foreground">
                {plan.name} <span className="text-xs font-normal text-success">Existing plan</span>
                {plan.price != null && <span className="ml-2 text-xs font-normal text-muted-foreground">Price {money(Number(plan.price))}</span>}
              </p>
            ) : (
              <>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <label className="block min-w-0 flex-1">
                    <span className="mb-1 block text-[11px] font-medium text-muted-foreground">New plan name (will be created)</span>
                    <Input className="h-9" value={plan.name} onChange={(event) => renamePlan(plan.key, event.target.value)} />
                  </label>
                  {plan.duplicateOf && (
                    <RemovePlan plan={plan} members={memberCounts[plan.key] || 0} choices={moveChoices(plan, planList, plans)} mergePlan={mergePlan} />
                  )}
                </div>
                {plan.duplicateOf && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Looks like a duplicate: “{plan.duplicateOf.name}” {plan.duplicateOf.id ? "(existing) " : ""}also gives {plan.duplicateOf.percent}% off. Remove asks where to move its members first.
                  </p>
                )}
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {field(plan, "price", "Price (₹)")}
                  {field(plan, "durationDays", "Validity (days)")}
                  {field(plan, "discountPercent", "Discount %")}
                </div>
                {plan.errors.length > 0 && <p className="mt-1 text-xs text-danger">{plan.errors.join(". ")}</p>}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const FIELD_LABELS = { phone: "Phone", plan: "Plan", name: "Name", amountPaid: "Amount", discountPercent: "Discount %" };

/* What the import took each column of the file to be, so the owner can check its guesses. */
function ColumnsFound({ columns }) {
  const hasPercent = columns.some((column) => column.field === "discountPercent");
  const hasAmount = columns.some((column) => column.field === "amountPaid");

  return (
    <section className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
      <p className="font-medium text-foreground">Columns found in your file</p>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
        {columns.map((column) => (
          <li key={`${column.field}-${column.heading}`} className="break-words">
            “{column.heading}” → {FIELD_LABELS[column.field]}
            {column.guessed ? " (guessed from its values)" : ""}
          </li>
        ))}
      </ul>
      {columns.filter((column) => column.field === "name").length > 1 && <p className="mt-1">Name parts are joined with a space, in the order first, middle, last.</p>}
      {!hasPercent && <p className="mt-1">No discount % column was found. A % written in the plan text, like “Gold 10%”, is still picked up.</p>}
      {!hasAmount && <p className="mt-1">No amount column was found, so members are enrolled at full price.</p>}
    </section>
  );
}

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground";

const optionLabel = (option) =>
  [amountLabel(option.amountPaid), option.date && formatDate(option.date), option.discountPercent !== "" && `${Number(option.discountPercent) || 0}%`, option.plan]
    .filter(Boolean)
    .join(" · ");

/* The balance in terms of the plan: red when overdrawn (owes the plan price plus the overdraft), amber when part used. */
function MoneyLine({ money: m }) {
  if (m.level === "red") {
    return (
      <p className="mt-2 text-xs font-medium text-danger">
        Due {money(m.due)} (the plan price). The {money(m.debt)} overdrawn is already used, so after paying {money(m.price)} the credit left is {money(m.creditAfterPayment)}.
      </p>
    );
  }

  return (
    <p className={`mt-2 text-xs ${m.level === "amber" || m.capped ? "text-warning" : "text-muted-foreground"}`}>
      Plan {money(m.price)} · balance {money(m.paid)}
      {m.due > 0 ? ` · ${money(m.due)} due to reach the full plan` : ""}
      {m.capped ? ` · above the plan price, so ${money(m.paid)} is recorded` : ""}
    </p>
  );
}

function ReviewRow({ group, plans, newPlans, changeGroup, chooseOption, removeGroup }) {
  const chosen = plans.find((plan) => plan.id === group.planChoice) || null;
  const fromFile = [
    group.option.date && formatDate(group.option.date),
    group.option.discountPercent !== "" && `${Number(group.option.discountPercent) || 0}% off`,
    group.option.plan,
  ].filter(Boolean);
  /* A card on a new plan the file already lists is selected on that entry; any other new name is "another". */
  const planSelectValue =
    group.planChoice === "new" && newPlans.some((plan) => plan.key === planKey(group.newName)) ? `new:${planKey(group.newName)}` : group.planChoice;
  const percentMismatch =
    chosen && group.option.discountPercent !== "" && Number(chosen.discountPercent) !== Number(group.option.discountPercent);

  const customIndex = group.options.findIndex((option) => option.custom);
  const pickCustom = () => {
    if (customIndex >= 0) return changeGroup(group.key, { selected: customIndex });
    changeGroup(group.key, { options: [...group.options, { ...group.option, amountPaid: "", date: "", custom: true }], selected: group.options.length });
  };

  const input = (label, value, onChange, className = "") => (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-[11px] font-medium text-muted-foreground">{label}</span>
      <Input className="h-9" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );

  return (
    <li className={`rounded-xl border border-border p-3 ${group.repeated ? "opacity-60" : ""}`}>
      <div className="grid gap-2 sm:grid-cols-2">
        {input("Phone", group.phone, (value) => changeGroup(group.key, { phone: value }))}
        {input("Name (needed for new customers)", group.name, (value) => changeGroup(group.key, { name: value }))}
      </div>

      {group.options.length > 1 ? (
        <fieldset className="mt-3">
          <legend className="text-xs font-medium text-foreground">This number has {group.options.length - (customIndex >= 0 ? 1 : 0)} amounts, newest first. Choose the one to use:</legend>
          <div className="mt-1 max-h-[50dvh] space-y-0.5 overflow-y-auto rounded-lg border border-border p-1">
            {group.options.map((option, index) => {
              if (option.custom) return null;
              const m = membershipMoney(group.money.price, option.amountPaid);
              return (
                <label key={index} className={`flex cursor-pointer items-start gap-2 rounded-md px-2 py-2 text-sm text-foreground hover:bg-muted/60 sm:items-center sm:py-1.5 ${group.selected === index ? "bg-muted" : ""}`}>
                  <input type="radio" className="mt-1 shrink-0 sm:mt-0" name={`amount-${group.key}`} checked={group.selected === index} onChange={() => chooseOption(group.key, index)} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                    <span className="shrink-0 font-semibold sm:w-24">{amountLabel(option.amountPaid)}</span>
                    <span className="min-w-0 flex-1 break-words text-xs text-muted-foreground sm:truncate sm:text-sm">
                      {[option.date ? formatDate(option.date) : "No date", option.discountPercent !== "" && `${Number(option.discountPercent) || 0}%`, option.plan].filter(Boolean).join(" · ")}
                    </span>
                    <span className={`shrink-0 text-xs ${m.level === "red" ? "text-danger" : m.level === "amber" ? "text-warning" : "text-muted-foreground"}`}>
                      {m.level === "red" ? `Overdrawn ${money(m.debt)} · due ${money(m.due)}` : `Balance ${money(m.paid)}${m.due > 0 ? ` · due ${money(m.due)}` : ""}`}
                    </span>
                  </span>
                </label>
              );
            })}
            <div className={`flex flex-col gap-2 rounded-md px-2 py-2 sm:flex-row sm:items-center ${customIndex >= 0 && group.selected === customIndex ? "bg-muted" : ""}`}>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-foreground">
                <input type="radio" className="shrink-0" name={`amount-${group.key}`} checked={customIndex >= 0 && group.selected === customIndex} onChange={pickCustom} />
                Custom amount
              </label>
              {customIndex >= 0 && (
                <Input
                  className="h-8 sm:max-w-[12rem]"
                  inputMode="decimal"
                  placeholder="e.g. 500 or -120 (blank = full plan)"
                  value={group.options[customIndex].amountPaid}
                  onChange={(event) => changeGroup(group.key, { options: group.options.map((option, index) => (index === customIndex ? { ...option, amountPaid: event.target.value } : option)) })}
                />
              )}
            </div>
          </div>
        </fieldset>
      ) : (
        input("Balance (blank = full plan, negative if overdrawn)", group.option.amountPaid, (value) => changeGroup(group.key, { options: [{ ...group.option, amountPaid: value }] }), "mt-2 max-w-[12rem]")
      )}

      <p className="mt-3 text-xs text-muted-foreground">
        In your file:{" "}
        <span className="font-medium text-foreground">
          {fromFile.length ? fromFile.join(" · ") : "no plan or % found in this row"}
        </span>
        {percentMismatch && <span className="text-danger"> The chosen plan gives {Number(chosen.discountPercent) || 0}% off, not {Number(group.option.discountPercent)}%.</span>}
      </p>

      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className="mb-1 block text-[11px] font-medium text-muted-foreground">Membership plan</span>
          <select
            className={selectClass}
            value={planSelectValue}
            onChange={(event) => {
              const value = event.target.value;
              const listed = newPlans.find((plan) => `new:${plan.key}` === value);
              changeGroup(group.key, listed ? { planChoice: "new", newName: listed.name } : { planChoice: value });
            }}
          >
            <optgroup label="Existing plans">
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} ({Number(plan.discountPercent) || 0}% off) · Existing
                </option>
              ))}
            </optgroup>
            {newPlans.length > 0 && (
              <optgroup label="New plans in this file">
                {newPlans.map((plan) => (
                  <option key={plan.key} value={`new:${plan.key}`}>
                    {plan.name} ({Number(plan.spec.discountPercent) || 0}% off) · New
                  </option>
                ))}
              </optgroup>
            )}
            <option value="new">+ Another new plan</option>
          </select>
        </label>
        {group.planChoice === "new" && input("New plan name", group.newName, (value) => changeGroup(group.key, { newName: value }))}
      </div>

      {!group.errors.length && <MoneyLine money={group.money} />}

      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <div className="min-w-0 flex-1">
          {group.errors.length > 0 && <p className="text-danger">{group.errors.join(". ")}</p>}
          {group.repeated && !group.errors.length && <p className="text-muted-foreground">Same phone and plan as an earlier row, so it is skipped.</p>}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Remove row" onClick={() => removeGroup(group.key)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

/* Everything a member card can be found by: name, phone, every amount, and the plan names (in the file and chosen). */
function memberSearchText(group, plans) {
  const chosen = plans.find((plan) => plan.id === group.planChoice);
  const amounts = group.options.flatMap((option) => [option.amountPaid, option.plan, option.discountPercent && `${option.discountPercent}%`, option.date]);
  return [group.name, group.phone, rowPhone(group.row), chosen?.name, group.planChoice === "new" && group.newName, group.row.plan, ...amounts].filter(Boolean).join(" ");
}

/* plans: the store's existing plans. defaultPlan: the plan to use for rows that name none. */
export function MembershipImportDialog({ open, onClose, plans = [], defaultPlan = null, onImported }) {
  const walletEnabled = useWalletEnabled();
  const state = useMembershipImport({ plans, defaultPlan, onImported });
  const newPlans = state.newPlanChoices;
  const { status } = state;
  const reviewing = status === "review" || status === "saving";
  const saving = status === "saving";

  const close = () => {
    state.reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={defaultPlan ? `Import members: ${defaultPlan.name}` : "Import members"}
      description={
        reviewing
          ? `${state.ready} to enroll as individual members.`
          : "Enrolls customers as individual members, paid by hand. Nothing is saved until you review the rows."
      }
      maxWidth="max-w-3xl"
      closeDisabled={saving || status === "reading"}
      closeOnBackdrop={false}
      footer={
        reviewing ? (
          <>
            {saving && <ImportProgress done={state.saveProgress.done} total={state.saveProgress.total} />}
            {state.error && <p role="alert" className="w-full text-sm text-danger">{state.error}</p>}
            {state.invalid > 0 && <span className="w-full text-xs text-danger sm:mr-auto sm:w-auto">{state.invalid} {state.invalid === 1 ? "item needs" : "items need"} fixing</span>}
            <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={state.reset} disabled={saving}>Start over</Button>
            <Button type="button" className="flex-1 sm:flex-none" onClick={state.save} disabled={saving || state.invalid > 0 || state.ready === 0}>
              {saving ? "Saving..." : `Enroll ${state.ready}`}
            </Button>
          </>
        ) : status === "done" ? (
          <Button type="button" className="w-full sm:w-auto" onClick={close}>Done</Button>
        ) : null
      }
    >
      {!reviewing && status !== "done" && state.error && <p role="alert" className="mb-3 text-sm text-danger">{state.error}</p>}

      {status === "done" ? (
        <div className="space-y-3">
          <p className="text-sm text-foreground">
            {state.outcome.enrolled} enrolled, {state.outcome.skipped} skipped, {state.outcome.failed} failed.
            {state.outcome.plansCreated.length > 0 && ` New plans created: ${state.outcome.plansCreated.join(", ")}.`}
          </p>
          {state.outcome.results.length > 100 && <p className="text-xs text-muted-foreground">Showing the first 100 of {state.outcome.results.length} rows that were not enrolled.</p>}
          <ul className="space-y-1 text-sm">
            {state.outcome.results.slice(0, 100).map((result, index) => (
              <li key={`${result.label}-${index}`} className={result.status === "failed" ? "text-danger" : "text-muted-foreground"}>
                {result.label}: {result.reason}
              </li>
            ))}
          </ul>
        </div>
      ) : reviewing ? (
        <div className="space-y-5">
          <ColumnsFound columns={state.columns} />
          <PlanReview planList={state.planList} memberCounts={state.memberCounts} plans={plans} changeSpec={state.changeSpec} renamePlan={state.renamePlan} mergePlan={state.mergePlan} />
          <ImportReviewList
            rows={state.groups}
            itemLabel="members"
            searchText={(group) => memberSearchText(group, plans)}
            renderRow={(group) => <ReviewRow group={group} plans={plans} newPlans={newPlans} changeGroup={state.changeGroup} chooseOption={state.chooseOption} removeGroup={state.removeGroup} />}
          />
        </div>
      ) : status === "reading" ? (
        <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm font-medium text-foreground">Reading file</p>
        </div>
      ) : (
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-10 text-center transition hover:bg-muted/50">
            <Upload className="h-6 w-6 text-primary" />
            <span className="text-sm font-semibold text-foreground">Choose an Excel or CSV file</span>
            <span className="text-xs text-muted-foreground">
              Columns: phone, name, balance (what the customer has left, negative if overdrawn), and plan and/or discountPercent. A date column (like "Paid on") is shown with each amount. Up to {MAX_FILE_ROWS.toLocaleString()} rows.
            </span>
            <input type="file" accept={ACCEPTED_FILES} className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; state.readFile(file); }} />
          </label>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            <li>
              A row's plan is matched by its name, then by its discount % against your plans. You can change the plan in a dropdown that lists every plan with its %.
              {defaultPlan ? ` Rows with neither go to ${defaultPlan.name}.` : ""} Choose "+ New plan" to create one; you set its price and validity before saving.
            </li>
            <li>A phone listed several times, or with several amounts in one cell (like "500, 1000"), shows every amount with its % and plan, and you choose one. Each card also shows the % your file gave.</li>
            <li>A negative balance (like -120) is allowed. It is saved as 0 credit with the overdraft added to what is due, shown in red. A part-used balance is shown in amber, and a blank balance means the full plan.</li>
            <li>A phone not in your customers is added when the row has a name. Anyone already active on the plan is skipped, not renewed.{walletEnabled ? " If a plan gives wallet credit, new members receive it." : ""}</li>
          </ul>
          <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={downloadTemplate}>
            <Download className="mr-1.5 h-4 w-4 text-primary" />
            Download Excel template
          </Button>
        </div>
      )}
    </Modal>
  );
}
