"use client";

import { Loader2, History, } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import { hoursBetween, statusChip } from "@/components/business/team/helpers";

export default function AttendanceHistory({
  history,
  historyFrom,
  setHistoryFrom,
  historyTo,
  setHistoryTo,
  historyUser,
  setHistoryUser,
  staffData,
  loadHistory,
  loadingHistory,
}) {
  return (
    <Card className="border-border p-3 shadow-sm sm:p-5">
      <div className="mb-3 flex items-center gap-2 border-b border-border pb-3">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted">
          <History className="h-3 w-3 text-muted-foreground" />
        </span>
        <h3 className="text-xs font-bold text-foreground">
          Attendance history
        </h3>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <div className="space-y-1">
          <Label className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
            From
          </Label>
          <Input
            type="date"
            value={historyFrom}
            onChange={(e) => setHistoryFrom(e.target.value)}
            className="h-8 w-full text-[10px] sm:w-40"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
            To
          </Label>
          <Input
            type="date"
            value={historyTo}
            onChange={(e) => setHistoryTo(e.target.value)}
            className="h-8 w-full text-[10px] sm:w-40"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
            Member
          </Label>
          <select
            className="h-8 w-full rounded-lg border border-border bg-card px-2 text-[10px] text-foreground sm:w-40"
            value={historyUser}
            onChange={(e) => setHistoryUser(e.target.value)}
          >
            <option value="">Everyone</option>
            {staffData?.staff.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name || m.phone}
              </option>
            ))}
          </select>
        </div>

        <Button
          variant="secondary"
          onClick={loadHistory}
          disabled={loadingHistory}
          className="col-span-2 h-8 w-full text-[10px] sm:col-span-1 sm:w-auto"
        >
          {loadingHistory && (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          )}
          Load records
        </Button>
      </div>

      {history && (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between px-1 sm:hidden">
            <span className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
              Logged shifts
            </span>
            <span className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
              Duration
            </span>
          </div>

          <div className="space-y-2 sm:hidden">
            {history.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                No records in this range.
              </p>
            ) : (
              history.map((r) => {
                const duration = hoursBetween(r.checkIn, r.checkOut);

                return (
                  <article
                    key={r.id}
                    className="rounded-lg border border-border bg-card p-2.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <ProfileCircle
                          name={r.name}
                          className="h-5 w-5 text-[8px]"
                        />
                        <p className="truncate text-[10px] font-bold text-foreground">
                          {r.name || "Unnamed"}
                          <span className="mx-1 text-muted-foreground/40">
                            ·
                          </span>
                          <span className="font-medium text-muted-foreground">
                            {r.date}
                          </span>
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold capitalize ${statusChip(
                          r.status,
                        )}`}
                      >
                        {r.status}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2 border-t border-border pt-2">
                      <div>
                        <p className="text-[7px] font-bold uppercase tracking-wide text-muted-foreground">
                          In
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-foreground">
                          {r.checkIn || "-"}
                        </p>
                      </div>

                      <div>
                        <p className="text-[7px] font-bold uppercase tracking-wide text-muted-foreground">
                          Out
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-foreground">
                          {r.checkOut || "-"}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-[7px] font-bold uppercase tracking-wide text-muted-foreground">
                          Total
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold text-foreground">
                          {duration || "-"}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto rounded-lg border sm:block">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-muted text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Member</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Check in</th>
                  <th className="px-3 py-2">Check out</th>
                  <th className="px-3 py-2">Hours</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {history.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      No records in this range.
                    </td>
                  </tr>
                )}

                {history.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2">{r.date}</td>
                    <td className="px-3 py-2 font-medium">
                      <span className="flex items-center gap-2">
                        <ProfileCircle
                          name={r.name}
                          className="h-6 w-6 text-[9px]"
                        />
                        {r.name || "Unnamed"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${statusChip(
                          r.status,
                        )}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-2">{r.checkIn || "-"}</td>
                    <td className="px-3 py-2">{r.checkOut || "-"}</td>
                    <td className="px-3 py-2">
                      {hoursBetween(r.checkIn, r.checkOut) || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}
