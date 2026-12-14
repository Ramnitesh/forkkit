"use client";

import { Search, Globe } from "lucide-react";
import { visitorJourneyStatus } from "@/components/platform/analytics/constants";
import { formatLastActivity, shortVisitorId } from "@/components/platform/analytics/format";

export default function VisitorList({
  visitorQuery,
  setVisitorQuery,
  handleVisitorSearch,
  visitorTotal,
  dateFrom,
  dateTo,
  visitorLoading,
  visitors,
  openVisitor,
  visitorOffset,
  loadMoreVisitors,
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

          <input
            value={visitorQuery}
            onChange={(event) =>
              setVisitorQuery(event.target.value)
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") handleVisitorSearch();
            }}
            placeholder="Search visitor id or page path…"
            className="w-72 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-300"
          />
        </div>

        <button
          type="button"
          onClick={handleVisitorSearch}
          className="rounded-xl bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          Search
        </button>

        <span className="ml-auto text-xs text-slate-400">
          {visitorTotal} unique{" "}
          {visitorTotal === 1 ? "visitor" : "visitors"} ·{" "}
          {dateFrom} to {dateTo}
        </span>
      </div>

      {visitorLoading && visitors.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
          Loading visitors…
        </div>
      ) : visitors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
          No visitors or signup journeys were recorded in this window yet.
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-400">
                  <th className="px-4 py-3 font-medium">Visitor journey</th>

                  <th className="px-4 py-3 font-medium">Current status</th>

                  <th className="px-4 py-3 font-medium">Came from</th>

                  <th className="px-4 py-3 font-medium">
                    Location
                  </th>

                  <th className="px-4 py-3 font-medium">Device</th>

                  <th className="px-4 py-3 font-medium text-right">
                    Last activity
                  </th>
                </tr>
              </thead>

              <tbody>
                {visitors.map((visitor) => {
                  const status = visitorJourneyStatus(visitor);

                  return <tr
                    key={visitor.visitorId}
                    onClick={() => openVisitor(visitor)}
                    className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50"
                  >
                    <td className="px-4 py-3">
                      <div className="break-all font-mono text-xs text-slate-800">
                        {shortVisitorId(visitor.visitorId)}
                      </div>

                      <div className="text-[11px] text-slate-400">
                        first seen{" "}
                        {formatLastActivity(visitor.firstSeenAt)}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`}>
                        {status.title}
                      </span>
                      <div className="mt-1 max-w-56 text-[11px] leading-4 text-slate-500">
                        {status.detail}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-xs font-medium text-slate-600">
                      {visitor.source || "Direct / unknown"}
                    </td>

                    <td className="px-4 py-3 text-xs text-slate-600">
                      <Globe className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-slate-400" />
                      {[
                        visitor.city,
                        visitor.region,
                        visitor.country,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Unknown"}
                    </td>

                    <td className="px-4 py-3 text-xs text-slate-500">
                      {visitor.deviceType || "-"}
                    </td>

                    <td className="px-4 py-3 text-right text-xs text-slate-500">
                      {formatLastActivity(visitor.lastSeenAt)}
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>

          {visitorOffset + 50 < visitorTotal && (
            <div className="text-center">
              <button
                type="button"
                onClick={loadMoreVisitors}
                disabled={visitorLoading}
                className="rounded-xl border px-4 py-2 text-xs font-medium disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
              >
                {visitorLoading ? "Loading…" : "Load more visitors"}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
