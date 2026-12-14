"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { History } from "lucide-react";

import ListSkeleton from "@/components/common/list-skeleton";
import StatusBadge from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import EmptyState from "@/components/common/empty-state";
import { platformApi } from "./platformApi";

/**
 * The record of "who changed what, when" for every privileged platform
 * action. Answers the question a business always asks after something
 * disappears: why is my feature gone, and who turned it off.
 */

const ACTION_TONES = {
  "tenant.suspend": "danger",
  "tenant.restore": "success",
  "feature.update": "primary",
  "feature.availability": "warning",
  "feature.grant": "info",
  "feature.revoke": "neutral",
};

export default function AuditLogTable({ entries, loading, onRefresh }) {
  const rows = useMemo(() => entries || [], [entries]);

  if (loading) return <ListSkeleton />;

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No activity recorded yet"
        description="Price changes, suspensions and feature grants will appear here."
        action={
          <Button type="button" variant="secondary" onClick={onRefresh}>
            Refresh
          </Button>
        }
      />
    );
  }

  return (
    <div className="bg-card border border-border rounded-2xl divide-y divide-border">
      {rows.map((entry) => (
        <motion.div
          key={entry.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-5 hover:bg-muted/60 transition-colors"
        >
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge tone={ACTION_TONES[entry.action]}>{entry.action}</StatusBadge>

            <p className="text-sm font-medium text-foreground min-w-0 flex-1">
              {entry.targetLabel || entry.targetId || "-"}
            </p>

            <time
              dateTime={entry.createdAt}
              className="shrink-0 text-xs text-muted-foreground"
            >
              {formatWhen(entry.createdAt)}
            </time>
          </div>

          <p className="mt-2 text-xs text-muted-foreground">
            by{" "}
            <span className="font-medium text-foreground">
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
          className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground"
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
