"use client";

import {
  Trash2,
  ShieldCheck,
  ShieldOff,
  Phone,
  Building2,
  Briefcase,
  Pencil,
  MoreVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import { normalizePhone } from "@/lib/core/phone";

export default function MemberRow({
  outlets,
  member,
  me,
  openEdit,
  toggleActive,
  removeMember,
}) {
  const outlet = outlets.find((o) => o.id === member.outletId);
  const isSelf = member.id === me?.id;

  return (
    <div
      className="relative overflow-visible rounded-xl border border-border bg-card p-3 shadow-sm sm:rounded-none sm:border-0 sm:bg-transparent sm:px-0 sm:py-4 sm:shadow-none"
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <ProfileCircle
            name={member.name}
            phone={member.phone}
            className="h-8 w-8 text-[11px] sm:h-9 sm:w-9"
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">
                {member.name || "Unnamed"}
                {isSelf && (
                  <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                    (you)
                  </span>
                )}
              </span>

              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  member.role === "owner"
                    ? "bg-warning-surface text-warning-foreground"
                    : member.role === "manager"
                      ? "bg-info-surface text-info-foreground"
                      : "bg-muted text-foreground"
                }`}
              >
                {member.role}
              </span>

              {member.role !== "owner" &&
                member.isActive === false && (
                  <span className="rounded-full bg-danger-surface px-2 py-0.5 text-[10px] font-bold text-danger-foreground">
                    deactivated
                  </span>
                )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Phone className="h-3 w-3" />
                {normalizePhone(member.phone) || "-"}
              </span>

              {member.email ? (
                <span>· {member.email}</span>
              ) : null}

              {member.outletId && outlet ? (
                <span className="flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  {outlet.name}
                </span>
              ) : null}

              {member.responsibility ? (
                <span className="flex items-center gap-1">
                  <Briefcase className="h-3 w-3" />
                  {member.responsibility}
                </span>
              ) : null}
            </div>

            {member.role === "manager" && (
              <p className="mt-1.5 text-xs font-medium text-info">
                Full access to every feature
              </p>
            )}

            {member.role === "owner" && (
              <p className="mt-1.5 text-[10px] text-muted-foreground sm:text-xs">
                Full administrative permissions
              </p>
            )}
          </div>
        </div>

        {/* MOBILE ACTION MENU */}
        {member.role !== "owner" &&
          member.role !== "super_admin" && (
            <details className="group relative z-[60] ml-auto shrink-0 sm:hidden">
              <summary
                className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground transition hover:bg-accent hover:text-foreground [&::-webkit-details-marker]:hidden"
                aria-label={`Actions for ${
                  member.name || "member"
                }`}
                title="Member actions"
              >
                <MoreVertical className="h-4 w-4" />
              </summary>

              <div className="absolute right-0 top-full z-[100] mt-1 w-44 overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.closest("details").open =
                      false;
                    openEdit(member);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-foreground transition hover:bg-muted"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit member
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.closest("details").open =
                      false;
                    toggleActive(member);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-foreground transition hover:bg-muted"
                >
                  {member.isActive === false ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Activate
                    </>
                  ) : (
                    <>
                      <ShieldOff className="h-3.5 w-3.5" />
                      Deactivate
                    </>
                  )}
                </button>

                <div className="my-1 border-t border-border" />

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.closest("details").open =
                      false;
                    removeMember(member);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-destructive transition hover:bg-danger-surface"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </details>
          )}

        {/* DESKTOP ACTIONS */}
        {member.role !== "owner" &&
          member.role !== "super_admin" && (
            <div className="hidden shrink-0 gap-1.5 sm:flex">
              <Button
                size="sm"
                variant="outline"
                onClick={() => openEdit(member)}
              >
                <Pencil className="mr-1 h-3.5 w-3.5" />
                Edit
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={() => toggleActive(member)}
              >
                {member.isActive === false ? (
                  <>
                    <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                    Activate
                  </>
                ) : (
                  <>
                    <ShieldOff className="mr-1 h-3.5 w-3.5" />
                    Deactivate
                  </>
                )}
              </Button>

              <Button
                size="icon"
                variant="danger"
                className="h-8 w-8"
                onClick={() => removeMember(member)}
                aria-label={`Delete ${member.name || "member"}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
      </div>

    </div>
  );
}
