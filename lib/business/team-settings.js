/*
 * Customer-facing team preference, owned by the Team & Staff page.
 *
 * Stored on `tenants."teamSettings"` (jsonb). When enabled, the storefront
 * offers "Prefer a team member?" at checkout (booking page and product cart)
 * and /api/booking or /api/checkout records the choice on the order. A tenant
 * that never saved this setting keeps the preference hidden.
 */

/*
 * Two incentives, each switched on its own: a target bonus (sales of the chosen items in a day, week, month,
 * quarter or year reach a target, the member earns that slab's bonus) and a per-item incentive (an amount or a
 * percent on each sale of a chosen product or category, no target).
 */
export const INCENTIVE_PERIODS = ["daily", "weekly", "monthly", "quarterly", "yearly"];
export const DEFAULT_INCENTIVE = {
  enabled: false,
  period: "monthly",
  productIds: [],
  categoryIds: [],
  slabs: [],
  perItem: { enabled: false, items: [] },
};
export const DEFAULT_INCENTIVES = { staff: DEFAULT_INCENTIVE, manager: DEFAULT_INCENTIVE };

const MAX_SLABS = 5;
const MAX_ITEM_RULES = 200;

const idList = (value) =>
  Array.isArray(value) ? [...new Set(value.map((id) => String(id || "").trim()).filter(Boolean))].slice(0, 500) : [];

/** Per-item rules: one per product or category, a fixed rupee amount per unit or a percent of the line. */
function normalizePerItem(value) {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const seen = new Set();
  const items = (Array.isArray(raw.items) ? raw.items : [])
    .map((rule) => {
      const type = rule?.type === "percent" ? "percent" : "fixed";
      const amount = Math.round(Number(rule?.value) * 100) / 100;

      return {
        kind: rule?.kind === "category" ? "category" : "product",
        id: String(rule?.id || "").trim(),
        type,
        value: type === "percent" ? Math.min(100, amount) : amount,
      };
    })
    .filter((rule) => rule.id && rule.value > 0 && Number.isFinite(rule.value))
    .filter((rule) => !seen.has(`${rule.kind}:${rule.id}`) && seen.add(`${rule.kind}:${rule.id}`))
    .slice(0, MAX_ITEM_RULES);

  return { enabled: raw.enabled === true, items };
}

/** Clamp a stored/requested incentive rule: positive whole-rupee targets and bonuses, sorted, no repeats. */
export function normalizeIncentive(value) {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const seen = new Set();
  const slabs = (Array.isArray(raw.slabs) ? raw.slabs : [])
    .map((slab) => ({
      target: Math.round(Number(slab?.target) * 100) / 100,
      bonus: Math.round(Number(slab?.bonus) * 100) / 100,
    }))
    .filter((slab) => slab.target > 0 && slab.bonus > 0 && Number.isFinite(slab.target) && Number.isFinite(slab.bonus))
    .sort((a, b) => a.target - b.target)
    .filter((slab) => !seen.has(slab.target) && seen.add(slab.target))
    .slice(0, MAX_SLABS);

  return {
    enabled: raw.enabled === true,
    period: INCENTIVE_PERIODS.includes(raw.period) ? raw.period : "monthly",
    productIds: idList(raw.productIds),
    categoryIds: idList(raw.categoryIds),
    slabs,
    perItem: normalizePerItem(raw.perItem),
  };
}

/** Staff and managers each have their own incentive rule. */
export function normalizeIncentives(value) {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? value : {};

  return { staff: normalizeIncentive(raw.staff), manager: normalizeIncentive(raw.manager) };
}

export const DEFAULT_TEAM_SETTINGS = {
  showStaffPreference: false,
  /* Self check-in is refused; attendance comes from the fingerprint device. */
  requireBiometric: false,
  incentive: DEFAULT_INCENTIVES,
};

/** Clamp a stored/requested value into the canonical shape. */
export function normalizeTeamSettings(value) {
  const raw =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  return {
    showStaffPreference:
      typeof raw.showStaffPreference === "boolean"
        ? raw.showStaffPreference
        : DEFAULT_TEAM_SETTINGS.showStaffPreference,
    requireBiometric:
      typeof raw.requireBiometric === "boolean"
        ? raw.requireBiometric
        : DEFAULT_TEAM_SETTINGS.requireBiometric,
    incentive: normalizeIncentives(raw.incentive),
  };
}

/** Resolve the effective customer-visible team setting for a tenant row. */
export function resolveTeamSettings(tenant) {
  return normalizeTeamSettings(tenant?.teamSettings);
}
