/* Names for shared-membership groups the system makes: "Family (2)" and "GRP-FAMILY-0007". */

/* The first free "Base (n)" from 2 up; `isTaken` is checked for each candidate. */
export async function postfixedGroupName(base, isTaken) {
  const clean = String(base || "").trim() || "Group";

  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${clean} (${n})`;
    if (!(await isTaken(candidate))) return candidate;
  }

  return `${clean} (${Date.now()})`;
}

/* GRP-<PLAN>-<NNNN>: the plan the group was made for, numbered after the groups the store already has. */
export async function generatedGroupName(planName, existingCount, isTaken) {
  const plan = String(planName || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 14);

  for (let n = Number(existingCount || 0) + 1; n < Number(existingCount || 0) + 1000; n += 1) {
    const candidate = ["GRP", plan, String(n).padStart(4, "0")].filter(Boolean).join("-");
    if (!(await isTaken(candidate))) return candidate;
  }

  return `GRP-${Date.now()}`;
}
