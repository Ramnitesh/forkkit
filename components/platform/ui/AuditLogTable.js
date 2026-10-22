"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { History } from "lucide-react";

import EmptyState from "./EmptyState";
import { platformApi } from "./platformApi";

/**
 * The record of "who changed what, when" for every privileged platform
 * action. Answers the question a business always asks after something
 * disappears: why is my feature gone, and who turned it off.
 */

const ACTION_CHIP = {
  "tenant.suspend": "bg-red-50 text-red-700",
  "tenant.restore": "bg-green-50 text-green-700",
  "feature.update": "bg-indigo-50 text-indigo-700",
  "feature.availability": "bg-amber-50 text-amber-700",
  "feature.grant": "bg-sky-50 text-sky-700",
  "feature.revoke": "bg-slate-100 text-slate-700",
};

export default function AuditLogTable({ entries, loading, onRefresh }) {
  const rows = useMemo(() => entries || [], [entries]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="p-5 animate-pulse">
            <div className="h-4 w-48 bg-slate-100 rounded" />
            <div className="mt-2 h-3 w-72 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No activity recorded yet"
        description="Price changes, suspensions and feature grants will appear here."
        action={
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        }
      />
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
      {rows.map((entry) => (
        <motion.div
          key={entry.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-5 hover:bg-slate-50/60 transition-colors"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-medium ${
                ACTION_CHIP[entry.action] || "bg-slate-100 text-slate-700"
              }`}
            >
              {entry.action}
            </span>

            <p className="text-sm font-medium text-slate-900 min-w-0 flex-1">
              {entry.targetLabel || entry.targetId || "-"}
            </p>

            <time
              dateTime={entry.createdAt}
              className="shrink-0 text-xs text-slate-400"
            >
              {formatWhen(entry.createdAt)}
            </time>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            by{" "}
            <span className="font-medium text-slate-700">
              {entry.actorName || "Unknown admin"}
            </span>
            {entry.targetType && (
              <>
                {" "}
                · {entry.targetType}
                {entry.targetId && entry.targetId !== entry.targetLabel && (
                  <> ({entry.targetId})</>
                )}
              </>
            )}
          </p>

          {entry.detail && <DetailChips detail={entry.detail} />}
        </motion.div>
      ))}
    </div>
  );
}

/**
 * Flatten the jsonb `detail` into a compact set of chips. Deliberately
 * shallow - an audit row is a receipt, not a diff viewer.
 */
function DetailChips({ detail }) {
  const entries = Object.entries(detail || {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );

  if (!entries.length) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {entries.map(([key, value]) => (
        <span
          key={key}
          className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600"
        >
          {key}: {formatValue(value)}
        </span>
      ))}
    </div>
  );
}

function formatValue(value) {
  if (value && typeof value === "object") {
    return Object.entries(value)
      .map(([key, inner]) => `${key}=${formatValue(inner)}`)
      .join(", ");
  }

  const text = String(value);

  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

function formatWhen(iso) {
  if (!iso) return "";

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return iso;

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
