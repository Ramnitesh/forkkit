/*
 * Shared memberships grouped for the screens: one entry per group, each with
 * its terms (runs), newest first.
 */

const sum = (rows, pick) => rows.reduce((total, row) => total + Number(pick(row) || 0), 0);

function describeRun(runId, members) {
  const live = members.filter((member) => member.status !== "cancelled");
  const status = members.some((member) => member.status === "active")
    ? "active"
    : live.length
      ? "expired"
      : "cancelled";

  return {
    runId,
    members,
    status,
    memberCount: live.length || members.length,
    funded: sum(live, (member) => member.amountPaid),
    used: sum(members, (member) => member.discountReceived),
    creditLeft: sum(live, (member) => member.remaining),
    /* The API reports the run's due on each of its rows. */
    due: status === "cancelled" ? 0 : Number(members[0]?.groupDue || 0),
    startedAt: members[0]?.startedAt,
    expiresAt: members[0]?.expiresAt,
    createdAt: members.reduce(
      (latest, member) => (String(member.createdAt) > latest ? String(member.createdAt) : latest),
      "",
    ),
  };
}

export function sharedGroups(memberships, groups = []) {
  const byGroup = new Map();

  for (const membership of memberships) {
    if (!membership.sharedRunId) continue;

    /* A run whose group was deleted stands on its own. */
    const key = String(membership.groupId || membership.sharedRunId);
    const runs = byGroup.get(key) || new Map();
    const runId = String(membership.sharedRunId);

    runs.set(runId, [...(runs.get(runId) || []), membership]);
    byGroup.set(key, runs);
  }

  return [...byGroup].map(([key, runs]) => {
    const terms = [...runs]
      .map(([runId, members]) => describeRun(runId, members))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const current = terms.find((term) => term.status !== "cancelled") || terms[0];
    const group = groups.find((item) => String(item.id) === key);

    return {
      id: key,
      groupId: group?.id || null,
      name: group?.name || "Shared group",
      description: group?.description || "",
      current,
      older: terms.filter((term) => term !== current),
    };
  });
}
