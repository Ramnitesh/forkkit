"use client";

/*
 * Shared industry picker.
 *
 * One component, two call sites: the public signup flow (step 1 picks the
 * industry, step 2 answers its setup questions) and the platform admin
 * "Change Business Type" panel. Both must offer exactly the same
 * industries in exactly the same order, otherwise a store created by an
 * admin ends up shaped differently from one created by the business.
 *
 * The component is fully controlled: the caller owns `{ industry, setup }`
 * and receives the next value through `onChange`. Nothing is stored here
 * except the drill-down state (which group is open).
 *
 * Server-safe imports only - `lib/business/industries.js` and `lib/business/industry-setup.js`
 * have no React or DB dependencies.
 */

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  BedDouble,
  Check,
  Dumbbell,
  Scissors,
  ShoppingBag,
  Sparkles,
  Utensils,
  Wrench,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  CUSTOM_INDUSTRY_SLUG,
  carryOverIndustrySetup,
  getDefaultIndustrySetup,
  getIndustryGroup,
  getIndustrySetup,
  getIndustriesByGroup,
} from "@/lib/business/industry-setup";

/* Group → icon, used for the picker tiles and the theme preview. */
export const INDUSTRY_GROUP_ICONS = {
  food: Utensils,
  retail: ShoppingBag,
  beauty: Scissors,
  health: Dumbbell,
  spaces: BedDouble,
  everyday: Wrench,
  other: Sparkles,
};

export { carryOverIndustrySetup };

/**
 * The industry picker.
 *
 * @param {object}   props
 * @param {object}   props.value  - `{ industry, setup }` - the current selection.
 * @param {Function} props.onChange - called with the next `{ industry, setup }`.
 * @param {string}   [props.className]
 */
export default function IndustryPicker({
  value,
  onChange,
  showIntro = true,
  className = "",
}) {
  const industry = value?.industry || null;
  const setup = value?.setup || {};

  /*
   * The picker is a two-level drill-down. `groupChoice` is `undefined` until
   * the visitor acts (then the open group is derived from the selected
   * industry), an explicit group key once they pick one - with `null`
   * meaning "back to the full industry list".
   */
  const [groupChoice, setGroupChoice] = useState(undefined);

  const industriesByGroup = useMemo(() => getIndustriesByGroup(), []);

  const selectedGroupKey = industry ? getIndustryGroup(industry) : null;

  const activeGroupKey =
    groupChoice === undefined ? selectedGroupKey : groupChoice;

  const activeGroupMeta =
    industriesByGroup.find((group) => group.key === activeGroupKey) || null;

  const emit = (nextIndustry, nextSetup) => {
    onChange?.({ industry: nextIndustry, setup: nextSetup });
  };

  /*
   * Open a broad industry in the picker. If a business type from a
   * *different* industry was already selected, clear it so the caller
   * cannot carry a stale choice forward.
   */
  const chooseGroup = (key) => {
    setGroupChoice(key);

    if (industry && getIndustryGroup(industry) !== key) {
      emit(null, {});
    }
  };

  /* Picking an industry switches the template and refreshes the answers. */
  const chooseIndustry = (slug) => {
    emit(slug, carryOverIndustrySetup(setup, slug));
  };

  /*
   * The free-text business type behind the "Other" choice. Picking it works
   * like picking any other industry - the industry is set first, then only
   * the typed value updates - so an answer from a previously picked industry
   * can never leak in.
   */
  const setCustomBusinessType = (text) => {
    const alreadyCustom = industry === CUSTOM_INDUSTRY_SLUG;

    emit(CUSTOM_INDUSTRY_SLUG, {
      ...(alreadyCustom
        ? setup
        : getDefaultIndustrySetup(CUSTOM_INDUSTRY_SLUG)),
      businessType: text,
    });
  };

  return (
    <div className={className}>
      {!activeGroupMeta ? (
        <>
          {showIntro && (
            <div className="mb-4">
              <h2 className="text-xl font-bold mb-1">
                Choose your industry
              </h2>

              <p className="text-sm text-muted-foreground">
                Pick the industry that fits you best - we&apos;ll then show
                the business types inside it.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {industriesByGroup.map((group) => {
              const GroupIcon = INDUSTRY_GROUP_ICONS[group.key] || Sparkles;
              const groupSelected = selectedGroupKey === group.key;

              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => chooseGroup(group.key)}
                  className="flex min-h-[88px] flex-row items-center gap-3 rounded-xl border-2 p-3 text-left transition hover:border-neutral-300 sm:min-h-[132px] sm:flex-col sm:items-start sm:gap-2"
                  style={{
                    borderColor: groupSelected ? "#ea580c" : "#e5e5e5",
                  }}
                  aria-pressed={groupSelected}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-black/[0.04]">
                    <GroupIcon className="h-4 w-4" />
                  </span>

                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-tight">{group.label}</span><span className="mt-1 block text-[11px] leading-tight text-muted-foreground">{group.blurb}</span><span className="mt-2 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{group.key === CUSTOM_INDUSTRY_SLUG ? "Custom type" : `${group.industries.length} business ${group.industries.length === 1 ? "type" : "types"}`}</span></span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="mb-4">
            <button
              type="button"
              onClick={() => setGroupChoice(null)}
              className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:underline"
            >
              <ArrowLeft className="h-3 w-3" />
              All industries
            </button>

            <h3 className="text-lg font-bold mb-1">
              {activeGroupKey === CUSTOM_INDUSTRY_SLUG
                ? "Other business type"
                : activeGroupMeta.label}
            </h3>

            <p className="text-sm text-muted-foreground">
              {activeGroupKey === CUSTOM_INDUSTRY_SLUG
                ? "Don't see your business in the list? Tell us what you do and we'll build a starter storefront around it."
                : "Choose your business type and we'll set up matching sample categories, products or services and a theme."}
            </p>
          </div>

          {activeGroupKey === CUSTOM_INDUSTRY_SLUG ? (
            <div
              className="rounded-xl border-2 p-4"
              style={{
                borderColor: industry === CUSTOM_INDUSTRY_SLUG ? "#475569" : "#e5e5e5",
              }}
            >
              <Label htmlFor="custom-business-type">Your business type *</Label>

              <Input
                id="custom-business-type"
                placeholder="e.g. Bicycle repair shop, Pet café, Cyber café"
                maxLength={60}
                autoComplete="off"
                value={setup.businessType || ""}
                onChange={(event) => setCustomBusinessType(event.target.value)}
              />

              <p className="mt-2 text-xs text-muted-foreground">
                Whatever you type becomes your business type - it does not have
                to exist in our list.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {activeGroupMeta.industries.map((item) => {
                const itemSetup = getIndustrySetup(item.slug);
                const selected = industry === item.slug;

                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => chooseIndustry(item.slug)}
                    className={`relative flex min-h-[68px] items-center gap-3 rounded-xl border-2 p-3 text-left transition ${ selected ? "shadow-md" : "hover:border-neutral-300" }`}
                    style={
                      selected
                        ? {
                            borderColor: itemSetup?.color || "#ea580c",
                            background: itemSetup?.tint || "#fff7ed",
                          }
                        : { borderColor: "#e5e5e5" }
                    }
                    aria-pressed={selected}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg"
                      style={{
                        backgroundColor: selected
                          ? "rgba(255,255,255,0.7)"
                          : "rgba(0,0,0,0.04)",
                      }}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>

                    <span className="min-w-0 flex-1 text-xs font-semibold leading-tight">
                      {item.label}
                    </span>

                    {selected && (
                      <Check
                        className="h-4 w-4 shrink-0"
                        style={{ color: itemSetup?.color }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * The industry-specific setup questions.
 *
 * Rendered on signup step 2 and in the platform admin "Change Business
 * Type" panel. The fields come from `INDUSTRY_SETUP[industry].fields`, so a
 * new industry only has to be described once in lib/business/industry-setup.js.
 *
 * @param {object}   props
 * @param {string}   props.industry - the selected industry slug.
 * @param {object}   props.setup    - the current answers.
 * @param {Function} props.onChange - called with the next answers object.
 * @param {boolean}  [props.keepBusinessType=false] - keep the "Other" business-type
 *   input visible even after a value exists (needed when step 2 is entered
 *   directly via ?industry=other, with no picker on step 1).
 * @param {string}   [props.className]
 */
export function IndustrySetupFields({
  industry,
  setup,
  onChange,
  footer = null,
  className = "",
  keepBusinessType = false,
}) {
  const industrySetup = industry ? getIndustrySetup(industry) : null;

  const currentSetup = setup || {};

  const customBusinessType = String(currentSetup.businessType || "").trim();

  /*
   * Normally the business-type input is skipped once it was captured in the
   * picker. Callers that start straight at the setup step (signup via
   * ?industry=other) pass keepBusinessType so it stays editable.
   */
  const fields = (industrySetup?.fields || []).filter(
    (field) =>
      !(
        !keepBusinessType &&
        industry === CUSTOM_INDUSTRY_SLUG &&
        field.key === "businessType" &&
        customBusinessType
      ),
  );

  if (!industrySetup || !fields.length) return null;

  const setField = (key, fieldValue) => {
    onChange?.({ ...currentSetup, [key]: fieldValue });
  };

  return (
    <div className={`space-y-3 rounded-xl border p-4 ${className}`}>
      <div>
        <h3 className="text-sm font-semibold">{industrySetup.setupTitle}</h3>

        <p className="text-xs text-muted-foreground">
          {industrySetup.setupDescription}
        </p>
      </div>

      <div className="space-y-3">
        {fields.map((field) => (
          <div key={field.key}>
            {field.type === "checkbox" ? (
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
                  checked={Boolean(currentSetup[field.key])}
                  onChange={(event) =>
                    setField(field.key, event.target.checked)
                  }
                />

                <span className="text-sm font-medium">
                  {field.label}
                  {field.hint && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {field.hint}
                    </span>
                  )}
                </span>
              </label>
            ) : (
              <>
                <Label className="text-xs">
                  {field.label}
                  {field.hint && (
                    <span className="ml-1 text-muted-foreground/70">
                      ({field.hint})
                    </span>
                  )}
                </Label>

                <Input
                  type={field.type === "number" ? "number" : "text"}
                  inputMode={field.type === "number" ? "numeric" : "text"}
                  placeholder={field.placeholder}
                  maxLength={field.type === "number" ? 10 : 80}
                  value={currentSetup[field.key] ?? ""}
                  onChange={(event) => setField(field.key, event.target.value)}
                />
              </>
            )}
          </div>
        ))}
      </div>

      {footer}
    </div>
  );
}
