"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Users,
  Loader2,
  Trash2,
  ShieldCheck,
  ShieldOff,
  Phone,
  Clock,
  Plus,
  UserCheck,
  LogIn,
  LogOut,
  CalendarDays,
  Building2,
  Briefcase,
  Pencil,
  History,
  ChevronDown,
  ChevronUp,
  Settings,
  MoreVertical,
  Check,
  Eye,
  X,
  LockKeyhole,
  ShoppingBag,
  Palette,
  UserRound,
  ReceiptText,
  Wallet,
  Crown,
  Boxes,
  Gift,
} from "lucide-react";

const PERMISSION_ICONS = {
  orders: ShoppingBag,
  products: Palette,
  customers: UserRound,
  invoices: ReceiptText,
  wallet: Wallet,
  membership: Crown,
  staff: Users,
  outlets: Building2,
  inventory: Boxes,
  resources: Briefcase,
  coupons: Gift,
};
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/use-confirm";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { ProfileCircle } from "@/components/business/ProfileCircle";
import Modal from "@/components/ui/modal";
import { normalizePhone } from "@/lib/phone";
import {
  DEFAULT_TEAM_SETTINGS,
  resolveTeamSettings,
} from "@/lib/team-settings";
import {
  PERMISSIONS,
  OWNER_ONLY_KEYS,
  PERMISSION_ACTIONS,
  DEFAULT_STAFF_PERMISSIONS,
} from "@/lib/permissions";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const ATTENDANCE_OPTIONS = [
  {
    value: "present",
    label: "Present",
    cls: "bg-success-surface text-success-foreground",
  },
  {
    value: "absent",
    label: "Absent",
    cls: "bg-danger-surface text-danger-foreground",
  },
  {
    value: "leave",
    label: "Leave",
    cls: "bg-info-surface text-info-foreground",
  },
  {
    value: "half_day",
    label: "Half day",
    cls: "bg-warning-surface text-warning-foreground",
  },
];

const GRANTABLE = Object.values(PERMISSIONS).filter(
  (p) => !OWNER_ONLY_KEYS.includes(p.key),
);

const today = () => new Date().toISOString().slice(0, 10);

const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

function hasGrant(perms, key, action) {
  const list = Array.isArray(perms) ? perms : [];
  return list.includes(`${key}:${action}`) || list.includes(key);
}

function grantedModuleCount(perms) {
  const list = Array.isArray(perms) ? perms : [];
  return new Set(list.map((g) => String(g).split(":")[0])).size;
}

function toggleGrant(perms, key, action) {
  const cur = new Set(Array.isArray(perms) ? perms : []);

  if (cur.has(key)) {
    cur.delete(key);
    PERMISSION_ACTIONS.forEach((a) => {
      cur.add(`${key}:${a}`);
    });
  }

  const permission = `${key}:${action}`;

  if (cur.has(permission)) {
    cur.delete(permission);
  } else {
    cur.add(permission);
  }

  const moduleGrants = [...cur].filter((grant) => grant.startsWith(`${key}:`));

  const hasAnyGrant = moduleGrants.length > 0;
  const hasNonReadGrant = moduleGrants.some((grant) => grant !== `${key}:read`);

  if (hasAnyGrant && !cur.has(`${key}:read`)) {
    cur.add(`${key}:read`);
  }

  if (!hasNonReadGrant && action !== "read") {
    cur.add(`${key}:read`);
  }

  return [...cur];
}

function hoursBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return null;

  const [hi, mi] = String(checkIn).split(":").map(Number);
  const [ho, mo] = String(checkOut).split(":").map(Number);

  if ([hi, mi, ho, mo].some((n) => Number.isNaN(n))) return null;

  let mins = ho * 60 + mo - (hi * 60 + mi);

  if (mins < 0) mins += 24 * 60;

  const h = Math.floor(mins / 60);
  const m = mins % 60;

  if (m) return `${h}h ${m}m`;
  return `${h}h`;
}

const STATUS_CHIP = {
  present: "bg-success-surface text-success-foreground",
  absent: "bg-danger-surface text-danger-foreground",
  leave: "bg-info-surface text-info-foreground",
  half_day: "bg-warning-surface text-warning-foreground",
};

function statusChip(status) {
  return STATUS_CHIP[status] || "bg-muted text-muted-foreground";
}

/* ------------------------------------------------------------------ */
/* permission matrix                                                   */
/* ------------------------------------------------------------------ */

function PermissionMatrix({ perms, onToggle, compact = false }) {
  const actionConfig = {
    read: {
      label: "View",
      description: "View and access",
      icon: Eye,
    },
    create: {
      label: "Add",
      description: "Create new",
      icon: Plus,
    },
    edit: {
      label: "Edit",
      description: "Modify existing",
      icon: Pencil,
    },
    delete: {
      label: "Delete",
      description: "Remove records",
      icon: Trash2,
    },
  };

  /* Feature icon component (from permissions catalog) */
  const FeatureIcon = PERMISSION_ICONS;

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {/* Matrix heading */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/50 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground sm:text-sm">
              Feature permissions
            </p>
            <p className="hidden text-[10px] text-muted-foreground sm:block">
              Choose what this team member can view, add, edit, and delete.
            </p>
          </div>
        </div>

        <span className="shrink-0 whitespace-nowrap rounded-full border border-border bg-card px-2 py-1 text-[9px] font-semibold text-muted-foreground sm:text-[10px]">
          {grantedModuleCount(perms)} of {GRANTABLE.length} enabled
        </span>
      </div>

      {/* Feature rows */}
      <div className="divide-y divide-border">
        {GRANTABLE.map((mod) => (
          <div
            key={mod.key}
            className="flex min-w-0 items-center gap-2 px-2.5 py-2.5 transition-colors hover:bg-muted/20 sm:gap-3 sm:px-4 sm:py-3"
          >
            {/* Feature information */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              {(() => {
                const Icon = PERMISSION_ICONS[mod.key];
                return Icon ? (
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                ) : null;
              })()}
              <p
                className="min-w-0 flex-1 truncate text-[11px] font-semibold text-foreground sm:text-xs"
                title={mod.label}
              >
                {mod.label}
              </p>

              <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground">
                {
                  PERMISSION_ACTIONS.filter((action) =>
                    hasGrant(perms, mod.key, action),
                  ).length
                }
                /4
              </span>
            </div>

            {/* Four compact horizontal permission buttons */}
            <div className="grid w-[176px] shrink-0 grid-cols-4 gap-1 sm:w-[240px] sm:gap-1.5">
              {PERMISSION_ACTIONS.map((action) => {
                const checked = hasGrant(perms, mod.key, action);
                const config = actionConfig[action];
                const Icon = config?.icon || Check;
                const isDelete = action === "delete";

                return (
                  <button
                    key={action}
                    type="button"
                    aria-label={`${config?.label || action} ${mod.label}`}
                    aria-pressed={checked}
                    title={`${mod.label}: ${config?.description || action}`}
                    onClick={() => onToggle(mod.key, action)}
                    className={`
                      flex h-8 min-w-0 items-center justify-center gap-0.5
                      rounded-md border px-0.5 text-[9px] font-semibold
                      transition-all duration-150
                      focus-visible:outline-none focus-visible:ring-2
                      focus-visible:ring-primary focus-visible:ring-offset-1
                      active:scale-95
                      sm:h-9 sm:gap-1 sm:px-1.5 sm:text-[10px]
                      ${
                        checked
                          ? isDelete
                            ? "border-danger/30 bg-danger-surface text-danger-foreground"
                            : "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                      }
                    `}
                  >
                    {checked ? (
                      <Check className="h-3 w-3 shrink-0" strokeWidth={3} />
                    ) : (
                      <Icon className="h-3 w-3 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Permission legend */}
      <div className="border-t border-border bg-muted/30 px-3 py-2 sm:px-4">
        <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
          {Object.entries(actionConfig).map(([action, config]) => {
            const Icon = config.icon;

            return (
              <div key={action} className="flex min-w-0 items-center gap-1">
                <Icon className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate text-[9px] text-muted-foreground sm:text-[10px]">
                  {config.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* page                                                                */
/* ------------------------------------------------------------------ */

export default function BusinessTeamPage() {
  const [confirm, confirmDialog] = useConfirm();

  const [me, setMe] = useState(null);
  const [tab, setTab] = useState("members");
  const [ready, setReady] = useState(false);

  /* members tab */
  const [members, setMembers] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    role: "staff",
    outletId: "",
    responsibility: "",
  });
  const [newPerms, setNewPerms] = useState([...DEFAULT_STAFF_PERMISSIONS]);
  const [editFor, setEditFor] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editPerms, setEditPerms] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const [expandedId, setExpandedId] = useState(null);

  /* shifts + attendance */
  const [staffData, setStaffData] = useState(null);
  const [date, setDate] = useState(today());
  const [shiftFor, setShiftFor] = useState(null);
  const [shiftForm, setShiftForm] = useState({
    dayOfWeek: 1,
    startTime: "09:00",
    endTime: "18:00",
  });
  const [overrideFor, setOverrideFor] = useState(null);
  const [overrideForm, setOverrideForm] = useState({
    status: "present",
    checkIn: "",
    checkOut: "",
    note: "",
  });
  const [savingOverride, setSavingOverride] = useState(false);

  /* attendance history */
  const [history, setHistory] = useState(null);
  const [historyUser, setHistoryUser] = useState("");
  const [historyFrom, setHistoryFrom] = useState(daysAgo(30));
  const [historyTo, setHistoryTo] = useState(today());
  const [loadingHistory, setLoadingHistory] = useState(false);

  /* staff self-service */
  const [self, setSelf] = useState(null);
  const [selfBusy, setSelfBusy] = useState(null);

  /* storefront preference */
  const [teamSettings, setTeamSettings] = useState({
    ...DEFAULT_TEAM_SETTINGS,
  });
  const [savingTeamSettings, setSavingTeamSettings] = useState(false);

  const role = me?.role;
  const isOwner = ["owner", "super_admin"].includes(role);
  const isManager = ["owner", "manager", "super_admin"].includes(role);
  const isStaffOnly = role === "staff";

  const openAddRef = useRef(() => setShowAdd(true));
  openAddRef.current = () => setShowAdd(true);

  useEffect(() => {
    if (!isOwner) return undefined;

    const action = {
      label: "New Member",
      onClick: () => openAddRef.current(),
      disabled: !ready,
    };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(
      new CustomEvent("forkkit:header-action", { detail: action }),
    );

    return () => {
      if (window.__forkkitHeaderAction === action) {
        window.__forkkitHeaderAction = null;
      }
      window.dispatchEvent(
        new CustomEvent("forkkit:header-action", { detail: null }),
      );
    };
  }, [isOwner, ready]);

  const token = () => localStorage.getItem("indocia-token");

  /* ---------------- data loads ---------------- */

  const loadMembers = useCallback(async () => {
    try {
      const res = await fetch("/api/business/team", {
        headers: { Authorization: `Bearer ${token()}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load team");

      setMembers(payload.members || []);
      setOutlets(payload.outlets || []);
    } catch (error) {
      toast.error(error.message);
    }
  }, []);

  const loadStaff = useCallback(async (forDate) => {
    try {
      const res = await fetch(
        `/api/business/staff?date=${encodeURIComponent(forDate)}`,
        { headers: { Authorization: `Bearer ${token()}` } },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load staff");

      setStaffData(payload);
    } catch (error) {
      toast.error(error.message);
    }
  }, []);

  const loadSelf = useCallback(async () => {
    try {
      const res = await fetch("/api/business/team/attendance/me", {
        headers: { Authorization: `Bearer ${token()}` },
      });

      const payload = await res.json();

      if (!res.ok) {
        throw new Error(payload.error || "Failed to load attendance");
      }

      setSelf(payload);
    } catch (error) {
      toast.error(error.message);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);

    try {
      const params = new URLSearchParams({
        from: historyFrom,
        to: historyTo,
      });

      if (historyUser) params.set("userId", historyUser);

      const res = await fetch(`/api/business/staff/attendance?${params}`, {
        headers: { Authorization: `Bearer ${token()}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load history");

      setHistory(payload.records || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingHistory(false);
    }
  }, [historyFrom, historyTo, historyUser]);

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

        setTab(
          user.role === "staff"
            ? "attendance"
            : ["owner", "super_admin"].includes(user.role)
              ? "members"
              : "shifts",
        );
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

  /* ---------------- members tab actions ---------------- */

  const addMember = async () => {
    if (!form.name.trim()) {
      toast.error("Please enter the member name");
      return;
    }

    if (!form.phone.trim()) {
      toast.error("Please enter the phone number");
      return;
    }

    setAdding(true);

    try {
      const res = await fetch("/api/business/team", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone,
          email: form.email.trim() || undefined,
          role: form.role,
          outletId: form.outletId || undefined,
          responsibility: form.responsibility.trim() || undefined,
          permissions: form.role === "manager" ? [] : newPerms,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to add member");

      toast.success(
        `${form.name} added - they can sign in with OTP and set a PIN`,
      );

      setShowAdd(false);
      setForm({
        name: "",
        phone: "",
        email: "",
        role: "staff",
        outletId: "",
        responsibility: "",
      });
      setNewPerms([...DEFAULT_STAFF_PERMISSIONS]);

      loadMembers();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  };

  const savePermission = async (member, permissions) => {
    const current = Array.isArray(member.permissions) ? member.permissions : [];

    setMembers((list) =>
      list.map((m) => (m.id === member.id ? { ...m, permissions } : m)),
    );

    try {
      const res = await fetch(`/api/business/team/${member.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ permissions }),
      });

      if (!res.ok) {
        const payload = await res.json();
        throw new Error(payload.error || "Failed to save permissions");
      }
    } catch (error) {
      toast.error(error.message);

      setMembers((list) =>
        list.map((m) =>
          m.id === member.id ? { ...m, permissions: current } : m,
        ),
      );
    }
  };

  const openEdit = (member) => {
    setEditForm({
      name: member.name || "",
      phone: member.phone || "",
      email: member.email || "",
      role: member.role,
      outletId: member.outletId || "",
      responsibility: member.responsibility || "",
    });

    setEditPerms(
      Array.isArray(member.permissions)
        ? [...member.permissions]
        : [...DEFAULT_STAFF_PERMISSIONS],
    );

    setEditFor(member);
  };

  const saveEdit = async () => {
    if (!editFor) return;

    if (!editForm.name?.trim()) {
      toast.error("Please enter the member name");
      return;
    }

    if (
      editForm.role !== editFor.role &&
      !(await confirm({
        title: "Change this role?",
        message:
          editForm.role === "manager"
            ? "Managers get full access to every feature (except team management)."
            : "They'll keep their granted permissions (or default Orders access if none).",
        confirmText: "Change role",
        destructive: false,
      }))
    ) {
      return;
    }

    setSavingEdit(true);

    try {
      const res = await fetch(`/api/business/team/${editFor.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          name: editForm.name.trim(),
          phone: editForm.phone.trim() || undefined,
          email: editForm.email.trim() || undefined,
          role: editForm.role,
          outletId: editForm.outletId || undefined,
          responsibility: editForm.responsibility.trim() || undefined,
          permissions: editForm.role === "manager" ? [] : editPerms,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to save");

      toast.success("Member updated");
      setEditFor(null);
      loadMembers();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleActive = async (member) => {
    const next = !member.isActive;

    try {
      const res = await fetch(`/api/business/team/${member.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ isActive: next }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(next ? "Account activated" : "Account deactivated");
      loadMembers();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const saveTeamSettings = async (patch) => {
    const previous = teamSettings;
    const next = { ...teamSettings, ...patch };

    setTeamSettings(next);
    setSavingTeamSettings(true);

    try {
      const res = await fetch("/api/business/tenant", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ teamSettings: next }),
      });

      const payload = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(payload.error || "Failed to save setting");

      setTeamSettings(resolveTeamSettings(payload.tenant || next));
      toast.success("Storefront team preference saved");
    } catch (error) {
      setTeamSettings(previous);
      toast.error(error.message);
    } finally {
      setSavingTeamSettings(false);
    }
  };

  const removeMember = async (member) => {
    if (
      !(await confirm({
        title: "Remove this team member?",
        message: `${
          member.name || member.phone
        }'s shifts and attendance will be deleted. Prefer deactivating to keep history.`,
        confirmText: "Remove member",
      }))
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/business/team/${member.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token()}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Member removed");
      loadMembers();
    } catch (error) {
      toast.error(error.message);
    }
  };

  /* ---------------- shifts + attendance actions ---------------- */

  const addShift = async () => {
    if (!shiftFor) return;

    try {
      const res = await fetch("/api/business/staff/shifts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ userId: shiftFor.id, ...shiftForm }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to add shift");

      toast.success("Shift added");
      setShiftFor(null);
      loadStaff(date);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const deleteShift = async (shiftId) => {
    try {
      const res = await fetch(
        `/api/business/staff/shifts?id=${encodeURIComponent(shiftId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token()}` },
        },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      loadStaff(date);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const markAttendance = async (member, status) => {
    try {
      const res = await fetch("/api/business/staff/attendance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ userId: member.id, date, status }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      loadStaff(date);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openOverride = (member) => {
    const a = (staffData.attendance || []).find((x) => x.userId === member.id);

    setOverrideForm({
      status: a?.status || "present",
      checkIn: a?.checkIn || "",
      checkOut: a?.checkOut || "",
      note: a?.note || "",
    });

    setOverrideFor(member);
  };

  const saveOverride = async () => {
    if (!overrideFor) return;

    setSavingOverride(true);

    try {
      const res = await fetch("/api/business/staff/attendance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          userId: overrideFor.id,
          date,
          status: overrideForm.status,
          checkIn: overrideForm.checkIn || undefined,
          checkOut: overrideForm.checkOut || undefined,
          note: overrideForm.note.trim() || undefined,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to save");

      toast.success("Attendance updated");
      setOverrideFor(null);
      loadStaff(date);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingOverride(false);
    }
  };

  const selfCheck = async (action) => {
    setSelfBusy(action);

    try {
      const res = await fetch("/api/business/team/attendance/me", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ action }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(action === "checkIn" ? "Checked in" : "Checked out");
      loadSelf();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSelfBusy(null);
    }
  };

  /* ---------------- derived data ---------------- */

  const attendanceFor = (userId) =>
    (staffData?.attendance || []).find((a) => a.userId === userId);

  const shiftsFor = (userId, dayOfWeek) =>
    (staffData?.shifts || []).filter(
      (s) => s.userId === userId && s.dayOfWeek === dayOfWeek,
    );

  const shiftCount = useMemo(
    () =>
      Object.fromEntries(
        (staffData?.staff || []).map((m) => [
          m.id,
          (staffData?.shifts || []).filter((s) => s.userId === m.id).length,
        ]),
      ),
    [staffData],
  );

  const tabs = [
    ...(isOwner
      ? [{ id: "members", label: "Members & Roles", icon: Users }]
      : []),
    ...(isManager ? [{ id: "shifts", label: "Shifts", icon: Clock }] : []),
    { id: "attendance", label: "Attendance", icon: UserCheck },
    ...(isManager
      ? [{ id: "settings", label: "Settings", icon: Settings }]
      : []),
  ];

  if (!ready) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-6">
      {/* TABS */}
      <div className="flex gap-1 rounded-xl bg-muted p-1 sm:border sm:bg-card">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition sm:gap-1.5 sm:px-3 sm:py-2 sm:text-sm ${
              tab === t.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <t.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="sm:hidden">
              {t.id === "members" ? "Members" : t.label}
            </span>
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {/* ============ MEMBERS & ROLES ============ */}
      {tab === "members" && (
        <div className="space-y-3 sm:space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center justify-between text-[11px] text-muted-foreground sm:block sm:text-sm">
              {members.filter((m) => m.role === "staff").length} staff ·{" "}
              {members.filter((m) => m.role === "manager").length} managers
              <span className="sm:hidden">
                Total: {members.length} accounts
              </span>
            </p>
          </div>

          <Card className="space-y-2 overflow-visible border-0 bg-transparent p-0 shadow-none sm:space-y-0 sm:border sm:bg-card sm:p-5 sm:shadow-sm">
            {!members.length ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No team members yet - add your first staff member or manager.
              </p>
            ) : (
              <div className="relative space-y-2 overflow-visible sm:space-y-0 sm:divide-y">
                {members.map((member) => {
                  const outlet = outlets.find((o) => o.id === member.outletId);
                  const isSelf = member.id === me?.id;

                  return (
                    <div
                      key={member.id}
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
                })}
              </div>
            )}
          </Card>

          <p className="text-xs text-muted-foreground">
            Everyone logs in at /business/login with their phone number + OTP.
            Staff only see the sections granted here; managers always have full
            access except team management.
          </p>
        </div>
      )}

      {/* ============ STOREFRONT SETTINGS ============ */}
      {tab === "settings" && isManager && (
        <div className="mx-auto max-w-2xl space-y-4">
          <Card className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold">Prefer a team member</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Show a team-member picker at storefront checkout, so customers
                  can request who serves them on bookings and product orders.
                  Off by default.
                </p>
              </div>

              <Switch
                checked={teamSettings.showStaffPreference}
                disabled={savingTeamSettings}
                onCheckedChange={(checked) =>
                  saveTeamSettings({ showStaffPreference: checked })
                }
                aria-label="Show team preference at checkout"
              />
            </div>

            <p className="mt-4 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
              The picker only appears where staff accounts exist. A
              customer&apos;s choice is stored on the order and shown on their
              order details page.
            </p>
          </Card>
        </div>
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
            <div className="space-y-4 sm:space-y-6">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-card p-2 shadow-sm sm:w-fit">
                <Label
                  htmlFor="att-date"
                  className="px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
                >
                  Date
                </Label>

                <div className="relative flex-1 sm:flex-none">
                  <CalendarDays className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="att-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-8 w-full border-0 bg-muted pl-8 pr-1 text-[11px] font-semibold shadow-none focus-visible:ring-0 sm:w-40"
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDate(today())}
                  className="h-8 border-primary/10 bg-primary/5 px-2 text-[10px] font-semibold text-primary hover:bg-primary/10 hover:text-primary"
                >
                  Today
                </Button>
              </div>

              {!staffData?.staff.length ? (
                <Card className="p-10 text-center">
                  <UserCheck className="mx-auto h-10 w-10 text-muted-foreground/30" />
                  <p className="mt-3 text-sm text-muted-foreground">
                    No team members yet. Add them from the Members &amp; Roles
                    tab.
                  </p>
                </Card>
              ) : (
                <section>
                  <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Daily log ({staffData.staff.length}{" "}
                    {staffData.staff.length === 1 ? "member" : "members"})
                  </p>

                  <div className="grid gap-2.5 lg:grid-cols-2">
                    {staffData.staff.map((member) => {
                      const a = attendanceFor(member.id);

                      const todayShifts = shiftsFor(
                        member.id,
                        new Date(`${date}T00:00:00`).getDay(),
                      );

                      const hours = hoursBetween(a?.checkIn, a?.checkOut);

                      return (
                        <Card
                          key={member.id}
                          className="overflow-hidden border-border p-3 shadow-sm sm:p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 gap-2.5">
                              <ProfileCircle
                                name={member.name}
                                phone={member.phone}
                                className="h-7 w-7 text-[10px]"
                              />

                              <div className="min-w-0">
                                <div className="truncate text-xs font-bold text-foreground">
                                  {member.name || "Unnamed"}
                                  <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
                                    {member.role}
                                  </span>
                                  {member.responsibility ? (
                                    <span className="ml-1 text-[11px] text-muted-foreground">
                                      · {member.responsibility}
                                    </span>
                                  ) : null}
                                </div>

                                <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                  <Clock className="h-3 w-3" />
                                  {todayShifts.length
                                    ? todayShifts
                                        .map(
                                          (s) => `${s.startTime}–${s.endTime}`,
                                        )
                                        .join(", ")
                                    : "No shift today"}
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <div className="text-[8px] font-medium uppercase tracking-wide text-muted-foreground">
                                {date}
                              </div>
                              <div className="mt-1 text-[10px] font-bold text-foreground">
                                {(a &&
                                  `${a.checkIn || "-:-"}–${a.checkOut || "-:-"}`) ||
                                  "Not marked"}
                              </div>
                              {hours ? (
                                <div className="mt-0.5 text-[9px] text-muted-foreground">
                                  {hours} worked
                                </div>
                              ) : null}
                            </div>
                          </div>

                          <div className="mt-3 border-t border-border pt-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {ATTENDANCE_OPTIONS.map((option) => {
                                const active = a?.status === option.value;

                                return (
                                  <button
                                    key={option.value}
                                    type="button"
                                    onClick={() =>
                                      markAttendance(member, option.value)
                                    }
                                    className={`min-w-[48px] rounded-lg border px-2 py-1.5 text-[9px] font-semibold transition sm:text-[10px] ${
                                      active
                                        ? `${option.cls} border-transparent`
                                        : "border-border bg-muted text-muted-foreground hover:border-border hover:bg-card"
                                    }`}
                                  >
                                    {option.label}
                                  </button>
                                );
                              })}

                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => openOverride(member)}
                              >
                                <Pencil className="mr-1 h-2.5 w-2.5" />
                                Edit times
                              </Button>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* HISTORY */}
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
            </div>
          )}
        </div>
      )}

      {/* ============ ADD MEMBER DIALOG ============ */}
      {showAdd && (
        <Modal
          open={showAdd}
          onClose={adding ? undefined : () => setShowAdd(false)}
          closeDisabled={adding}
          maxWidth="max-w-3xl"
          title="Add team member"
          onSave={addMember}
          saving={adding}
          saveLabel="Add member"
          bodyClassName="max-h-[min(72vh,720px)] space-y-4 overflow-y-auto overscroll-contain px-1"
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="add-role">Role</Label>
                <select
                  id="add-role"
                  className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <option value="staff">
                    Staff - grant specific permissions
                  </option>
                  <option value="manager">Manager - full access</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-name">Name</Label>
                <Input
                  id="add-name"
                  placeholder="Priya Sharma"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="h-10"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="add-phone">Phone (login)</Label>
                <PhoneInput
                  id="add-phone"
                  value={form.phone}
                  onChange={(phone) => setForm({ ...form, phone })}
                />
              </div>

              {outlets.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="add-outlet">Outlet</Label>
                  <select
                    id="add-outlet"
                    className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                    value={form.outletId}
                    onChange={(e) =>
                      setForm({ ...form, outletId: e.target.value })
                    }
                  >
                    <option value="">Any / all outlets</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="add-resp">Responsibility (optional)</Label>
                <Input
                  id="add-resp"
                  placeholder="e.g. hair stylist, kitchen, front desk"
                  value={form.responsibility}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      responsibility: e.target.value,
                    })
                  }
                  className="h-10"
                />
              </div>
            </div>

            {form.role === "staff" && (
              <div className="border-t border-border pt-4">
                <div className="mb-2 flex items-start gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground">
                      Set feature access
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      Select the actions this staff member can perform. You can
                      change these permissions later.
                    </p>
                  </div>
                </div>

                <PermissionMatrix
                  perms={newPerms}
                  onToggle={(key, action) =>
                    setNewPerms((p) => toggleGrant(p, key, action))
                  }
                />
              </div>
            )}

            {form.role === "manager" && (
              <div className="flex items-start gap-3 rounded-xl border border-info/20 bg-info-surface/50 p-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-info" />
                <div>
                  <p className="text-xs font-bold text-foreground">
                    Manager access
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Managers automatically get access to all business features
                    except team management.
                  </p>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* ============ EDIT MEMBER DIALOG ============ */}
      {editFor && (
        <Modal
          open={Boolean(editFor)}
          onClose={savingEdit ? undefined : () => setEditFor(null)}
          closeDisabled={savingEdit}
          maxWidth="max-w-3xl"
          title="Edit team member"
          onSave={saveEdit}
          saving={savingEdit}
          saveLabel="Save changes"
          bodyClassName="max-h-[min(72vh,720px)] space-y-4 overflow-y-auto overscroll-contain px-1"
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="edit-role">Role</Label>
                <select
                  id="edit-role"
                  className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  value={editForm.role}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      role: e.target.value,
                    })
                  }
                >
                  <option value="staff">Staff</option>
                  <option value="manager">Manager</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  value={editForm.name || ""}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      name: e.target.value,
                    })
                  }
                  className="h-10"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone Number</Label>
                <PhoneInput
                  id="edit-phone"
                  value={editForm.phone || ""}
                  onChange={(phone) =>
                    setEditForm({
                      ...editForm,
                      phone,
                    })
                  }
                />
              </div>

              {outlets.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="edit-outlet">Outlet</Label>
                  <select
                    id="edit-outlet"
                    className="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                    value={editForm.outletId || ""}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        outletId: e.target.value,
                      })
                    }
                  >
                    <option value="">Any / all outlets</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="edit-resp">Responsibility</Label>
                <Input
                  id="edit-resp"
                  placeholder="e.g. hair stylist, kitchen, front desk"
                  value={editForm.responsibility || ""}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      responsibility: e.target.value,
                    })
                  }
                  className="h-10"
                />
              </div>
            </div>

            {editForm.role === "staff" && (
              <div className="border-t border-border pt-4">
                <div className="mb-2 flex items-start gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground">
                      Manage feature access
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      Update what this staff member can view, add, edit, and
                      delete.
                    </p>
                  </div>
                </div>

                <PermissionMatrix
                  perms={editPerms}
                  onToggle={(key, action) =>
                    setEditPerms((p) => toggleGrant(p, key, action))
                  }
                />
              </div>
            )}

            {editForm.role === "manager" && (
              <div className="flex items-start gap-3 rounded-xl border border-info/20 bg-info-surface/50 p-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-info" />
                <div>
                  <p className="text-xs font-bold text-foreground">
                    Manager access
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Managers automatically get access to all business features
                    except team management. Individual permissions are not
                    required.
                  </p>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* ============ ATTENDANCE OVERRIDE DIALOG ============ */}
      {overrideFor && (
        <Modal
          open={Boolean(overrideFor)}
          onClose={savingOverride ? undefined : () => setOverrideFor(null)}
          closeDisabled={savingOverride}
          maxWidth="max-w-md"
          title={`Attendance - ${
            overrideFor.name || overrideFor.phone
          } · ${date}`}
          onSave={saveOverride}
          saving={savingOverride}
          saveLabel="Save"
          bodyClassName="space-y-3"
        >
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="ov-status">Status</Label>
              <select
                id="ov-status"
                className="h-9 w-full rounded-lg border bg-card px-2 text-sm"
                value={overrideForm.status}
                onChange={(e) =>
                  setOverrideForm({
                    ...overrideForm,
                    status: e.target.value,
                  })
                }
              >
                {ATTENDANCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label htmlFor="ov-checkin">Check in (HH:MM)</Label>
                <Input
                  id="ov-checkin"
                  type="time"
                  value={overrideForm.checkIn}
                  onChange={(e) =>
                    setOverrideForm({
                      ...overrideForm,
                      checkIn: e.target.value,
                    })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="ov-checkout">Check out (HH:MM)</Label>
                <Input
                  id="ov-checkout"
                  type="time"
                  value={overrideForm.checkOut}
                  onChange={(e) =>
                    setOverrideForm({
                      ...overrideForm,
                      checkOut: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ov-note">Note</Label>
              <Input
                id="ov-note"
                value={overrideForm.note}
                onChange={(e) =>
                  setOverrideForm({
                    ...overrideForm,
                    note: e.target.value,
                  })
                }
              />
            </div>
          </div>
        </Modal>
      )}

      {confirmDialog}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* small presentational sections                                       */
/* ------------------------------------------------------------------ */

function ShiftsTab({
  data,
  date,
  shiftFor,
  setShiftFor,
  shiftForm,
  setShiftForm,
  addShift,
  deleteShift,
  shiftsFor,
  shiftCount,
}) {
  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data.staff.length) {
    return (
      <Card className="p-10 text-center">
        <UserCheck className="mx-auto h-10 w-10 text-muted-foreground/30" />
        <p className="mt-3 text-sm text-muted-foreground">
          No staff yet. Add team members from the Members &amp; Roles tab.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {data.staff.map((member) => {
          const perf = data.performance?.[member.id] || {
            orders: 0,
            revenue: 0,
          };

          return (
            <Card key={member.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-2.5">
                  <ProfileCircle
                    name={member.name}
                    phone={member.phone}
                    className="h-8 w-8 text-[11px]"
                  />

                  <div>
                    <div className="text-sm font-bold">
                      {member.name || "Unnamed"}
                      <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        {member.role}
                      </span>
                      {member.responsibility ? (
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          · {member.responsibility}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="h-3 w-3" />
                      {shiftCount[member.id] || 0} weekly shifts
                    </div>
                  </div>
                </div>

                <div className="max-w-[150px] shrink-0 rounded-xl bg-muted p-2.5 text-right">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    30-day
                  </div>
                  <div
                    className="break-words text-sm font-bold leading-tight tabular-nums"
                    title={`${perf.orders} orders`}
                  >
                    {perf.orders} orders
                  </div>
                  <div
                    className="break-words text-xs leading-tight text-muted-foreground tabular-nums"
                    title={inr(perf.revenue)}
                  >
                    {inr(perf.revenue)}
                  </div>
                </div>
              </div>

              {/* WEEKLY SHIFTS */}
              <div className="mt-3 flex flex-wrap gap-1">
                {DAY_LABELS.map((day, dayIndex) => {
                  const dayShifts = shiftsFor(member.id, dayIndex);

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        setShiftFor(member);
                        setShiftForm({
                          dayOfWeek: dayIndex,
                          startTime: "09:00",
                          endTime: "18:00",
                        });
                      }}
                      title={
                        dayShifts.length
                          ? dayShifts
                              .map((s) => `${s.startTime}–${s.endTime}`)
                              .join(", ")
                          : `Add ${day} shift`
                      }
                      className={`rounded-lg border px-2 py-1 text-[10px] font-medium ${
                        dayShifts.length
                          ? "border-primary/20 bg-primary/5 text-foreground"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setShiftFor(member);
                    setShiftForm({
                      dayOfWeek: new Date(`${date}T00:00:00`).getDay(),
                      startTime: "09:00",
                      endTime: "18:00",
                    });
                  }}
                  className="rounded-lg border border-dashed px-1.5 py-1 text-muted-foreground hover:border-primary/30 hover:text-primary"
                  aria-label="Add shift"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* SHIFT DIALOG */}
      {shiftFor && (
        <Modal
          open={Boolean(shiftFor)}
          onClose={() => setShiftFor(null)}
          maxWidth="max-w-md"
          title={`Weekly shifts - ${shiftFor.name || shiftFor.phone}`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShiftFor(null)}>
                Close
              </Button>
              <Button variant="primary" onClick={addShift}>
                <Plus className="mr-1 h-4 w-4" />
                Add shift
              </Button>
            </>
          }
          bodyClassName="space-y-4"
        >
          <div className="space-y-1.5">
            {(data.shifts || [])
              .filter((s) => s.userId === shiftFor.id)
              .map((shift) => (
                <div
                  key={shift.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <span>
                    <span className="font-semibold">
                      {DAY_LABELS[shift.dayOfWeek]}
                    </span>{" "}
                    {shift.startTime}–{shift.endTime}
                  </span>

                  <button
                    type="button"
                    onClick={() => deleteShift(shift.id)}
                    className="text-danger hover:text-danger-foreground"
                    aria-label="Delete shift"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

            {!(data.shifts || []).some((s) => s.userId === shiftFor.id) && (
              <p className="text-xs text-muted-foreground">
                No shifts yet - add one below.
              </p>
            )}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Day</Label>
              <select
                className="h-9 w-full rounded-lg border bg-card px-2 text-sm"
                value={shiftForm.dayOfWeek}
                onChange={(e) =>
                  setShiftForm({
                    ...shiftForm,
                    dayOfWeek: Number(e.target.value),
                  })
                }
              >
                {DAY_LABELS.map((day, index) => (
                  <option key={day} value={index}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Start</Label>
              <Input
                type="time"
                value={shiftForm.startTime}
                onChange={(e) =>
                  setShiftForm({
                    ...shiftForm,
                    startTime: e.target.value,
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">End</Label>
              <Input
                type="time"
                value={shiftForm.endTime}
                onChange={(e) =>
                  setShiftForm({
                    ...shiftForm,
                    endTime: e.target.value,
                  })
                }
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function MyAttendance({ self, selfBusy, onCheck, hoursBetween }) {
  if (!self) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const todayRec = self.today;
  const hours = hoursBetween(todayRec?.checkIn, todayRec?.checkOut);
  const checkedIn = Boolean(todayRec?.checkIn);
  const checkedOut = Boolean(todayRec?.checkOut);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-primary" />
          <h3 className="text-base font-bold">My attendance</h3>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          {self.member?.name || "You"} · {today()} ·{" "}
          {self.member?.responsibility || self.member?.role}
        </p>

        <div className="mt-4 flex items-center gap-1.5 text-sm">
          <Clock className="h-4 w-4 text-muted-foreground" />
          {self.shiftsToday?.length ? (
            <span className="font-medium">
              {self.shiftsToday
                .map((s) => `${s.startTime}–${s.endTime}`)
                .join(", ")}
            </span>
          ) : (
            <span className="text-muted-foreground">No shift today</span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-muted p-3 text-center">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Check in
            </div>
            <div className="mt-0.5 text-lg font-bold">
              {todayRec?.checkIn || "-:-"}
            </div>
          </div>

          <div className="rounded-xl bg-muted p-3 text-center">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Check out
            </div>
            <div className="mt-0.5 text-lg font-bold">
              {todayRec?.checkOut || "-:-"}
            </div>
          </div>

          <div className="rounded-xl bg-muted p-3 text-center">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Worked
            </div>
            <div className="mt-0.5 text-lg font-bold">{hours || "-"}</div>
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <Button
            className="flex-1"
            variant={checkedIn ? "secondary" : "primary"}
            disabled={checkedIn || selfBusy === "checkIn"}
            onClick={() => onCheck("checkIn")}
          >
            {selfBusy === "checkIn" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="mr-2 h-4 w-4" />
            )}
            {checkedIn ? "Checked in" : "Check in"}
          </Button>

          <Button
            className="flex-1"
            variant={!checkedIn || checkedOut ? "secondary" : "primary"}
            disabled={!checkedIn || checkedOut || selfBusy === "checkOut"}
            onClick={() => onCheck("checkOut")}
          >
            {selfBusy === "checkOut" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="mr-2 h-4 w-4" />
            )}
            {checkedOut ? "Checked out" : "Check out"}
          </Button>
        </div>
      </Card>

      {/* HISTORY */}
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-muted-foreground" />
          <h3 className="text-base font-bold">My history</h3>
        </div>

        <div className="mt-3 max-h-80 overflow-y-auto">
          {!self.history?.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No attendance records yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="pb-2">Date</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Check in</th>
                  <th className="pb-2">Check out</th>
                  <th className="pb-2">Hours</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {self.history.map((r) => (
                  <tr key={r.date}>
                    <td className="py-1.5">{r.date}</td>
                    <td className="py-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${statusChip(
                          r.status,
                        )}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-1.5">{r.checkIn || "-"}</td>
                    <td className="py-1.5">{r.checkOut || "-"}</td>
                    <td className="py-1.5">
                      {hoursBetween(r.checkIn, r.checkOut) || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
