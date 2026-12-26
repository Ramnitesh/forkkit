"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import SearchInput from "@/components/common/search-input";
import IncentiveItemRules from "@/components/business/team/incentive-item-rules";
import useIncentiveItems from "@/components/business/team/use-incentive-items";
import SelectField from "@/components/common/select-field";

const MAX_SLABS = 5;

const PERIODS = [
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
  ["quarterly", "Quarterly"],
  ["yearly", "Yearly"],
];

const toDraft = (incentive) => ({
  enabled: Boolean(incentive?.enabled),
  period: incentive?.period || "monthly",
  perItemEnabled: Boolean(incentive?.perItem?.enabled),
  itemRules: (incentive?.perItem?.items || []).map((rule) => ({ ...rule, value: String(rule.value ?? "") })),
  scopeMode: incentive?.productIds?.length || incentive?.categoryIds?.length ? "selected" : "all",
  productIds: incentive?.productIds || [],
  categoryIds: incentive?.categoryIds || [],
  slabs: (incentive?.slabs?.length ? incentive.slabs : [{ target: "", bonus: "" }]).map((slab) => ({
    target: String(slab.target ?? ""),
    bonus: String(slab.bonus ?? ""),
  })),
});

const chip = (on) =>
  `rounded-full px-2.5 py-1 text-xs font-medium ${on ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"}`;

/* The products, services and categories an incentive can be limited to. */
function ScopePicker({ draft, setDraft }) {
  const items = useIncentiveItems();
  const [query, setQuery] = useState("");

  const term = query.trim().toLowerCase();
  const matches = (name) => !term || String(name || "").toLowerCase().includes(term);
  const categories = (items?.categories || []).filter((category) => matches(category.name));
  /* With categories picked, list only their products (plus any already chosen). */
  const products = useMemo(
    () =>
      (items?.products || [])
        .filter(
          (product) =>
            !draft.categoryIds.length ||
            draft.categoryIds.includes(String(product.categoryId)) ||
            draft.productIds.includes(product.id),
        )
        .filter((product) => matches(product.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, draft.categoryIds, draft.productIds, term],
  );

  const toggle = (key, id) =>
    setDraft((current) => ({
      ...current,
      [key]: current[key].includes(id) ? current[key].filter((value) => value !== id) : [...current[key], id],
    }));

  if (!items) return <p className="text-xs text-muted-foreground">Loading products…</p>;

  return (
    <div className="max-h-64 space-y-3 overflow-y-auto rounded-xl border border-border p-3">
      <SearchInput value={query} onChange={setQuery} placeholder="Search categories and products" label="Search categories and products" />
      {categories.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-bold text-muted-foreground">Categories</p>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((category) => (
              <button key={category.id} type="button" onClick={() => toggle("categoryIds", category.id)} className={chip(draft.categoryIds.includes(category.id))}>
                {category.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="mb-1 text-xs font-bold text-muted-foreground">Products / services</p>
        <div className="flex flex-wrap gap-1.5">
          {products.map((product) => (
            <button key={product.id} type="button" onClick={() => toggle("productIds", product.id)} className={chip(draft.productIds.includes(product.id))}>
              {product.name}
            </button>
          ))}
          {!products.length && (
            <p className="text-xs text-muted-foreground">{!items.products.length ? "No products yet." : "No matches."}</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* Two incentives per role, each with its own switch: a target bonus over a period, and an amount or percent per item sold. */
export default function IncentiveCard({ role = "staff", teamSettings, savingTeamSettings, saveTeamSettings }) {
  const rule = teamSettings.incentive?.[role];
  const isManager = role === "manager";
  const [draft, setDraft] = useState(() => toDraft(rule));

  useEffect(() => {
    setDraft(toDraft(rule));
  }, [rule]);

  const slabs = draft.slabs.map((slab) => ({ target: Number(slab.target), bonus: Number(slab.bonus) }));
  const filled = slabs.filter((slab) => slab.target > 0 || slab.bonus > 0);
  const slabsValid = filled.every((slab) => slab.target > 0 && slab.bonus > 0);
  const scopeValid = draft.scopeMode === "all" || draft.productIds.length > 0 || draft.categoryIds.length > 0;
  const itemRules = draft.itemRules.map((item) => ({ ...item, value: Number(item.value) }));
  const itemsValid = itemRules.every((item) => item.value > 0 && (item.type !== "percent" || item.value <= 100));
  const canSave =
    slabsValid &&
    scopeValid &&
    itemsValid &&
    (!draft.enabled || filled.length > 0) &&
    (!draft.perItemEnabled || itemRules.length > 0);

  const patch = (changes) => setDraft((current) => ({ ...current, ...changes }));
  const setSlab = (index, key, value) =>
    setDraft((current) => ({
      ...current,
      slabs: current.slabs.map((slab, position) => (position === index ? { ...slab, [key]: value } : slab)),
    }));

  const save = () =>
    saveTeamSettings({
      incentive: {
        ...teamSettings.incentive,
        [role]: {
          enabled: draft.enabled,
          period: draft.period,
          productIds: draft.scopeMode === "selected" ? draft.productIds : [],
          categoryIds: draft.scopeMode === "selected" ? draft.categoryIds : [],
          slabs: filled,
          perItem: { enabled: draft.perItemEnabled, items: itemRules },
        },
      },
    });

  return (
    <Card className="space-y-5 p-5">
      <div>
        <h2 className="text-base font-bold">{isManager ? "Manager incentive" : "Staff incentive"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Paid out separately from commission. {isManager ? "A manager's sales are their outlet's sales." : "A staff member's sales are the items tagged to them."} Both are off by default.
        </p>
      </div>

      <section className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold">Target bonus</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">A bonus when sales in a period reach a target.</p>
          </div>
          <Switch
            checked={draft.enabled}
            disabled={savingTeamSettings}
            onCheckedChange={(checked) => patch({ enabled: checked })}
            aria-label={`Turn ${role} target bonus on`}
          />
        </div>

        {draft.enabled && (
          <div className="space-y-4">
            <SelectField label="Period" value={draft.period} onChange={(value) => patch({ period: value })} options={PERIODS} form className="max-w-[12rem]" />

            <div>
              <p className="mb-1.5 text-xs font-semibold text-foreground">Sales that count</p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => patch({ scopeMode: "all" })} className={chip(draft.scopeMode === "all")}>
                  All products and services
                </button>
                <button type="button" onClick={() => patch({ scopeMode: "selected" })} className={chip(draft.scopeMode === "selected")}>
                  Selected only
                </button>
              </div>
              {draft.scopeMode === "selected" && (
                <div className="mt-2">
                  <ScopePicker draft={draft} setDraft={setDraft} />
                  {!scopeValid && <p className="mt-1 text-[11px] text-danger">Pick at least one product or category.</p>}
                </div>
              )}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-foreground">Targets</p>
              <div className="space-y-2">
                {draft.slabs.map((slab, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input type="number" min="0" inputMode="decimal" placeholder="Sales target ₹" value={slab.target} onChange={(event) => setSlab(index, "target", event.target.value)} className="h-9" aria-label="Sales target" />
                    <Input type="number" min="0" inputMode="decimal" placeholder="Bonus ₹" value={slab.bonus} onChange={(event) => setSlab(index, "bonus", event.target.value)} className="h-9" aria-label="Bonus" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 shrink-0 text-muted-foreground"
                      disabled={draft.slabs.length === 1}
                      onClick={() => patch({ slabs: draft.slabs.filter((_, position) => position !== index) })}
                      aria-label="Remove target"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
              {draft.slabs.length < MAX_SLABS && (
                <Button type="button" variant="ghost" size="sm" className="mt-1 h-8 gap-1 px-2 text-xs" onClick={() => patch({ slabs: [...draft.slabs, { target: "", bonus: "" }] })}>
                  <Plus className="h-3.5 w-3.5" />
                  Add target
                </Button>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Only the highest target reached pays. Sales are what the customer paid for the counted items, after discounts and before tax. A refund can take a bonus back.
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-4 border-t border-border pt-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold">Per-item incentive</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">An amount or a percent on every sale of a chosen product or category. No target.</p>
          </div>
          <Switch
            checked={draft.perItemEnabled}
            disabled={savingTeamSettings}
            onCheckedChange={(checked) => patch({ perItemEnabled: checked })}
            aria-label={`Turn ${role} per-item incentive on`}
          />
        </div>

        {draft.perItemEnabled && (
          <div className="space-y-2">
            <IncentiveItemRules rules={draft.itemRules} onChange={(next) => patch({ itemRules: next })} />
            {!itemsValid && <p className="text-[11px] text-danger">Every item needs an amount above 0 (a percent can be at most 100).</p>}
            <p className="text-[11px] text-muted-foreground">
              A product's own rule beats its category's. A percent is of the item's price after discounts and before tax. It is earned as the bill is paid and taken back on a refund or cancel.
            </p>
          </div>
        )}
      </section>

      <div className="flex justify-end">
        <Button type="button" onClick={save} disabled={savingTeamSettings || !canSave} className="h-9">
          Save
        </Button>
      </div>
    </Card>
  );
}
