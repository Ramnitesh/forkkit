"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { MAX_FILE_ROWS, runInChunks } from "@/lib/core/chunked-import";
import { groupRows, matchPlan, membershipMoney, planKey, planSpecErrors, rowErrors, rowPhone, rowsFromTable } from "@/lib/growth/membership-import/rows.mjs";
import { checkFile } from "@/lib/business/customer-import/sheet";
import { makeRequestKey } from "../utils";

/* The plan a file line starts on: the existing plan it matches, else a new one named after it. */
function planFor(option, plans, defaultPlan) {
  const match = matchPlan(option, plans, defaultPlan);
  const percent = option.discountPercent;

  return {
    planChoice: match ? match.id : "new",
    newName: option.plan || (percent !== "" ? `${Number(percent) || 0}% Membership` : ""),
  };
}

/* State of one upload: choose a file → review customers and plans → save in chunks. */
export function useMembershipImport({ plans, defaultPlan, onImported }) {
  const [groups, setGroups] = useState([]);
  const [specEdits, setSpecEdits] = useState({});
  const [status, setStatus] = useState("upload");
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState(null);
  const [columns, setColumns] = useState([]);
  const [saveProgress, setSaveProgress] = useState({ done: 0, total: 0 });
  const nextKey = useRef(0);
  const batchKey = useRef("");

  const reviewed = useMemo(() => {
    const seen = new Set();

    return groups.map((group) => {
      const option = group.options[group.selected];
      const existing = group.planChoice === "new" ? null : plans.find((plan) => plan.id === group.planChoice) || null;
      const row = {
        planId: existing ? existing.id : "",
        plan: existing ? existing.name : group.newName,
        name: group.name,
        phone: group.phone,
        amountPaid: option.amountPaid,
      };
      const id = `${rowPhone(row) || row.phone}|${row.planId || planKey(row.plan)}`;
      const repeated = seen.has(id);
      seen.add(id);

      return { ...group, row, option, repeated, errors: rowErrors(row) };
    });
  }, [groups, plans]);

  /* New plans the owner is about to create, one per name, with numbers to review. */
  const planList = useMemo(() => {
    const found = new Map();

    for (const group of reviewed) {
      const key = planKey(group.row.plan);
      if (group.planChoice !== "new" || !key || found.has(key)) continue;

      const existing = plans.find((plan) => planKey(plan.name) === key) || null;
      const spec = { price: "", durationDays: "365", discountPercent: group.option.discountPercent || "0", ...specEdits[key] };

      found.set(key, { key, name: group.row.plan, existing, price: existing?.price, spec, errors: existing ? [] : planSpecErrors(spec) });
    }

    /* A new plan with the same discount % as an existing or earlier plan is likely a duplicate of it. */
    const list = [...found.values()];

    return list.map((plan, index) => {
      const percent = Number(plan.spec.discountPercent);
      if (plan.existing || !(percent > 0)) return plan;

      const sameExisting = plans.find((item) => Number(item.discountPercent) === percent);
      const sameEarlier = list.slice(0, index).find((item) => !item.existing && Number(item.spec.discountPercent) === percent);

      if (sameExisting) return { ...plan, duplicateOf: { id: sameExisting.id, name: sameExisting.name, percent } };
      if (sameEarlier) return { ...plan, duplicateOf: { name: sameEarlier.name, percent } };
      return plan;
    });
  }, [reviewed, plans, specEdits]);

  /* Price, paid and due for each card, so nothing is a surprise: paid is never above the price, due never below 0. */
  const cards = useMemo(
    () =>
      reviewed.map((group) => {
        const existing = group.planChoice === "new" ? null : plans.find((plan) => plan.id === group.planChoice) || null;
        const spec = planList.find((plan) => plan.key === planKey(group.row.plan))?.spec;
        return { ...group, money: membershipMoney(existing ? existing.price : spec?.price, group.row.amountPaid) };
      }),
    [reviewed, plans, planList],
  );

  /* Every new plan the file implies, even one no card uses right now, so it stays pickable after a card moves off it. */
  const newPlanChoices = useMemo(() => {
    const found = new Map(planList.filter((plan) => !plan.existing).map((plan) => [plan.key, plan]));

    for (const group of groups) {
      for (const option of group.options) {
        const { planChoice, newName } = planFor(option, plans, defaultPlan);
        const key = planKey(newName);
        if (planChoice === "new" && key && !found.has(key)) found.set(key, { key, name: newName, existing: null, spec: { discountPercent: option.discountPercent || "0" } });
      }
    }

    return [...found.values()];
  }, [groups, planList, plans, defaultPlan]);

  const memberCounts = useMemo(() => {
    const counts = {};
    for (const group of reviewed) {
      if (group.planChoice === "new") counts[planKey(group.row.plan)] = (counts[planKey(group.row.plan)] || 0) + 1;
    }
    return counts;
  }, [reviewed]);

  const planInvalid = planList.filter((plan) => plan.errors.length).length;
  const invalid = reviewed.filter((group) => group.errors.length).length + planInvalid;
  const ready = reviewed.filter((group) => !group.errors.length && !group.repeated).length;

  const reset = () => {
    setGroups([]);
    setSpecEdits({});
    setStatus("upload");
    setError("");
    setOutcome(null);
    batchKey.current = "";
  };

  const readFile = async (file) => {
    if (!file) return;
    const problem = checkFile(file);
    if (problem) return setError(problem);

    setError("");
    setStatus("reading");

    try {
      const { readSheetRows } = await import("@/lib/business/customer-import/sheet");
      const found = await readSheetRows(file, rowsFromTable, "phone");
      if (!found.length) throw new Error("No members were found in the file.");
      if (found.length > MAX_FILE_ROWS) throw new Error(`Found ${found.length} rows. Import up to ${MAX_FILE_ROWS} per file.`);

      setColumns(found.columns || []);
      const grouped = groupRows(found);
      setGroups(grouped.map((group) => ({ ...group, ...planFor(group.options[0], plans, defaultPlan), key: (nextKey.current += 1) })));
      setStatus("review");
    } catch (readError) {
      setError(readError?.message || "Could not read the file.");
      setStatus("upload");
    }
  };

  const changeGroup = (key, patch) => setGroups((current) => current.map((group) => (group.key === key ? { ...group, ...patch } : group)));
  const chooseOption = (key, selected) =>
    setGroups((current) => current.map((group) => (group.key === key ? { ...group, selected, ...planFor(group.options[selected], plans, defaultPlan) } : group)));
  /* Renames a new plan everywhere the file uses it. */
  const renamePlan = (key, name) => {
    setGroups((current) => current.map((group) => (group.planChoice === "new" && planKey(group.newName) === key ? { ...group, newName: name } : group)));
    setSpecEdits((current) => {
      if (!current[key] || planKey(name) === key) return current;
      const { [key]: moved, ...rest } = current;
      return { ...rest, [planKey(name)]: moved };
    });
  };

  /* Removes a duplicate new plan: its members move to the plan it duplicates. */
  /* Moves every member of a new plan onto another plan (an existing one by id, or another new one by name), which drops the plan. */
  const mergePlan = (plan, chosen) => {
    const target = chosen || plan.duplicateOf;
    if (!target) return;

    setGroups((current) =>
      current.map((group) => {
        if (group.planChoice !== "new" || planKey(group.newName) !== plan.key) return group;
        return target.id ? { ...group, planChoice: target.id } : { ...group, newName: target.name };
      }),
    );
  };

  const removeGroup = (key) => setGroups((current) => current.filter((group) => group.key !== key));
  const changeSpec = (key, patch) => setSpecEdits((current) => ({ ...current, [key]: { ...current[key], ...patch } }));

  const save = async () => {
    setStatus("saving");
    setError("");
    /* One key per review: a chunk sent again after a dropped connection enrolls nobody twice. */
    batchKey.current = batchKey.current || makeRequestKey();

    const items = reviewed.filter((group) => !group.repeated);
    const total = { enrolled: 0, skipped: 0, failed: 0, plansCreated: [], results: [] };

    const send = async (chunk, index) => {
      const chunkPlans = new Set(chunk.map((group) => planKey(group.row.plan)));
      const response = await fetch("/api/business/membership/import", {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token")}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: `${batchKey.current}-${index}`,
          rows: chunk.map((group) => group.row),
          newPlans: planList
            .filter((plan) => !plan.existing && chunkPlans.has(plan.key))
            .map((plan) => ({ name: plan.name, ...plan.spec })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Import failed.");

      total.enrolled += data.enrolled;
      total.skipped += data.skipped;
      total.failed += data.failed;
      total.plansCreated.push(...data.plansCreated);
      total.results.push(...data.results.filter((result) => result.status !== "enrolled"));
    };

    const { done, error: failure } = await runInChunks(items, send, (saved, count) => setSaveProgress({ done: saved, total: count }));

    if (done > 0) await onImported?.();

    if (failure) {
      /* Rows already sent leave the review. Anyone enrolled before the failure is skipped as already active on a retry. */
      const saved = new Set(items.slice(0, done).map((group) => group.key));
      setGroups((current) => current.filter((group) => !saved.has(group.key)));
      batchKey.current = "";
      setError(`${done} of ${items.length} done. ${failure.message || "Import failed."}`);
      setStatus("review");
      return;
    }

    toast.success(`${total.enrolled} enrolled, ${total.skipped} skipped, ${total.failed} failed.`);
    setOutcome(total);
    setStatus("done");
  };

  return { columns, groups: cards, planList, memberCounts, newPlanChoices, status, saveProgress, error, outcome, invalid, ready, reset, readFile, changeGroup, chooseOption, removeGroup, changeSpec, renamePlan, mergePlan, save };
}
