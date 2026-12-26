"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Users, Clock, UserCheck, Settings, Percent, Target } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/use-confirm";
import { resolveTeamSettings } from "@/lib/business/team-settings";
import { today } from "@/components/business/team/constants";
import { hoursBetween, token } from "@/components/business/team/helpers";
import ShiftsTab from "@/components/business/team/shifts-tab";
import MyAttendance from "@/components/business/team/my-attendance";
import useTeamMembers from "@/components/business/team/use-team-members";
import useStaff from "@/components/business/team/use-staff";
import useAttendanceHistory from "@/components/business/team/use-attendance-history";
import useSelfAttendance from "@/components/business/team/use-self-attendance";
import useTeamSettings from "@/components/business/team/use-team-settings";
import useHeaderRefresh from "@/components/business/header/use-header-refresh";
import useNewMemberHeaderAction from "@/components/business/team/use-new-member-header-action";
import CommissionTab from "@/components/business/team/commission-tab";
import IncentiveTab from "@/components/business/team/incentive-tab";
import TeamTabs from "@/components/business/team/team-tabs";
import MembersTab from "@/components/business/team/members-tab";
import SettingsTab from "@/components/business/team/settings-tab";
import DailyAttendance from "@/components/business/team/daily-attendance";
import AddMemberDialog from "@/components/business/team/add-member-dialog";
import EditMemberDialog from "@/components/business/team/edit-member-dialog";
import OverrideDialog from "@/components/business/team/override-dialog";
import ListSkeleton from "@/components/common/list-skeleton";

export default function BusinessTeamPage() {
  const [confirm, confirmDialog] = useConfirm();

  const [me, setMe] = useState(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTabState] = useState("members");

  /* Kept in the URL, so a refresh opens the same tab. */
  const setTab = (next) => {
    setTabState(next);
    router.replace(`/business/team?tab=${encodeURIComponent(next)}`, { scroll: false });
  };
  const [ready, setReady] = useState(false);

  const {
    members,
    outlets,
    showAdd,
    setShowAdd,
    adding,
    form,
    setForm,
    newPerms,
    setNewPerms,
    editFor,
    setEditFor,
    editForm,
    setEditForm,
    editPerms,
    setEditPerms,
    savingEdit,
    loadMembers,
    addMember,
    openEdit,
    saveEdit,
    toggleActive,
    removeMember,
  } = useTeamMembers({ confirm });
  const {
    history,
    loadHistory,
    historyUser,
    setHistoryUser,
    historyFrom,
    setHistoryFrom,
    historyTo,
    setHistoryTo,
  } = useAttendanceHistory();
  const {
    staffData,
    date,
    setDate,
    shiftFor,
    setShiftFor,
    shiftForm,
    setShiftForm,
    overrideFor,
    setOverrideFor,
    overrideForm,
    setOverrideForm,
    savingOverride,
    loadStaff,
    addShift,
    deleteShift,
    markAttendance,
    openOverride,
    saveOverride,
    attendanceFor,
    shiftsFor,
    shiftCount,
  } = useStaff(loadHistory);
  const {
    self,
    selfBusy,
    loadSelf,
    selfCheck,
  } = useSelfAttendance();
  const {
    teamSettings,
    setTeamSettings,
    savingTeamSettings,
    saveTeamSettings,
  } = useTeamSettings();

  const role = me?.role;
  const isOwner = ["owner", "super_admin"].includes(role);
  const isManager = ["owner", "manager", "super_admin"].includes(role);
  const isStaffOnly = role === "staff";

  useNewMemberHeaderAction(isOwner, ready, setShowAdd);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch("/api/business/me", {
          headers: { Authorization: `Bearer ${token()}` },
        });

        const payload = await res.json();

        if (!res.ok) {
          throw new Error(payload.error || "Failed to load account");
        }

        if (cancelled) return;

        const user = payload.user;

        setMe(user);
        setTeamSettings(
          resolveTeamSettings(payload.tenant || payload.business),
        );

        if (["owner", "super_admin"].includes(user.role)) {
          await loadMembers();
        }

        if (["owner", "manager", "super_admin"].includes(user.role)) {
          await loadStaff(today());
        }

        if (user.role === "staff") {
          await loadSelf();
        }

        if (cancelled) return;

        const allowed =
          user.role === "staff"
            ? ["earnings", "incentive", "attendance"]
            : ["owner", "super_admin"].includes(user.role)
              ? ["members", "shifts", "attendance", "settings"]
              : ["shifts", "attendance", "earnings", "incentive", "settings"];
        const wanted = searchParams.get("tab");

        setTabState(wanted && allowed.includes(wanted) ? wanted : allowed[0]);
      } catch (error) {
        if (!cancelled) toast.error(error.message);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isManager && staffData && date !== staffData.date) {
      loadStaff(date);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  /* The header refresh button: reload what this role can see, for the date being viewed. */
  useHeaderRefresh(() => {
    const jobs = [];

    if (isOwner) jobs.push(loadMembers());
    if (isManager) jobs.push(loadStaff(date), loadHistory());
    if (me?.role === "staff") jobs.push(loadSelf());

    return Promise.all(jobs);
  }, ready);

  const tabs = [
    ...(isOwner
      ? [{ id: "members", label: "Members & Roles", icon: Users }]
      : []),
    ...(isManager ? [{ id: "shifts", label: "Shifts", icon: Clock }] : []),
    /* Everyone on the team can see their own earnings; it needs no page permission. Staff open on it. */
    ...(role === "staff"
      ? [
          { id: "earnings", label: "My earnings", icon: Percent },
          { id: "incentive", label: "My incentive", icon: Target },
        ]
      : []),
    { id: "attendance", label: "Attendance", icon: UserCheck },
    ...(role === "manager"
      ? [
          { id: "earnings", label: "My earnings", icon: Percent },
          { id: "incentive", label: "My incentive", icon: Target },
        ]
      : []),
    ...(isManager
      ? [{ id: "settings", label: "Settings", icon: Settings }]
      : []),
  ];

  if (!ready) {
    return (
      <ListSkeleton />
    );
  }

  return (
    <div className="space-y-3 sm:space-y-6">
      {/* TABS */}
      <TeamTabs tabs={tabs} setTab={setTab} tab={tab} />

      {/* ============ MEMBERS & ROLES ============ */}
      {tab === "members" && (
        <MembersTab
          members={members}
          outlets={outlets}
          me={me}
          openEdit={openEdit}
          toggleActive={toggleActive}
          removeMember={removeMember}
        />
      )}

      {/* ============ STOREFRONT SETTINGS ============ */}
      {tab === "settings" && isManager && (
        <SettingsTab
          teamSettings={teamSettings}
          savingTeamSettings={savingTeamSettings}
          saveTeamSettings={saveTeamSettings}
        />
      )}

      {/* ============ SHIFTS ============ */}
      {tab === "shifts" && (
        <ShiftsTab
          data={staffData}
          date={date}
          shiftFor={shiftFor}
          setShiftFor={setShiftFor}
          shiftForm={shiftForm}
          setShiftForm={setShiftForm}
          addShift={addShift}
          deleteShift={deleteShift}
          shiftsFor={shiftsFor}
          shiftCount={shiftCount}
        />
      )}

      {/* ============ MY EARNINGS ============ */}
      {tab === "earnings" && (
        <div className="mx-auto max-w-6xl">
          <CommissionTab self />
        </div>
      )}

      {/* ============ MY INCENTIVE ============ */}
      {tab === "incentive" && (
        <div className="mx-auto max-w-6xl">
          <IncentiveTab self />
        </div>
      )}

      {/* ============ ATTENDANCE ============ */}
      {tab === "attendance" && (
        <div className="mx-auto max-w-6xl space-y-4 sm:space-y-6">
          {isStaffOnly ? (
            <MyAttendance
              self={self}
              selfBusy={selfBusy}
              onCheck={selfCheck}
              hoursBetween={hoursBetween}
            />
          ) : (
            <DailyAttendance
              history={history}
              date={date}
              setDate={setDate}
              staffData={staffData}
              attendanceFor={attendanceFor}
              shiftsFor={shiftsFor}
              markAttendance={markAttendance}
              openOverride={openOverride}
              historyFrom={historyFrom}
              setHistoryFrom={setHistoryFrom}
              historyTo={historyTo}
              setHistoryTo={setHistoryTo}
              historyUser={historyUser}
              setHistoryUser={setHistoryUser}
            />
          )}
        </div>
      )}

      {/* ============ ADD MEMBER DIALOG ============ */}
      {showAdd && (
        <AddMemberDialog
          showAdd={showAdd}
          adding={adding}
          setShowAdd={setShowAdd}
          addMember={addMember}
          form={form}
          setForm={setForm}
          outlets={outlets}
          newPerms={newPerms}
          setNewPerms={setNewPerms}
        />
      )}

      {/* ============ EDIT MEMBER DIALOG ============ */}
      {editFor && (
        <EditMemberDialog
          editFor={editFor}
          savingEdit={savingEdit}
          setEditFor={setEditFor}
          saveEdit={saveEdit}
          editForm={editForm}
          setEditForm={setEditForm}
          outlets={outlets}
          editPerms={editPerms}
          setEditPerms={setEditPerms}
        />
      )}

      {/* ============ ATTENDANCE OVERRIDE DIALOG ============ */}
      {overrideFor && (
        <OverrideDialog
          overrideFor={overrideFor}
          savingOverride={savingOverride}
          setOverrideFor={setOverrideFor}
          date={date}
          saveOverride={saveOverride}
          overrideForm={overrideForm}
          setOverrideForm={setOverrideForm}
        />
      )}

      {confirmDialog}
    </div>
  );
}
