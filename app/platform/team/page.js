"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Shield, KeyRound } from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import PlatformSearch from "@/components/platform/ui/PlatformSearch";
import LoadingState from "@/components/platform/ui/LoadingState";
import EmptyState from "@/components/platform/ui/EmptyState";
import Modal from "@/components/platform/ui/Modal";
import { platformApi } from "@/components/platform/ui/platformApi";

const PERMISSION_OPTIONS = [
  { key: "platform_super_admin", label: "Super Admin (full access)" },
  { key: "dashboard", label: "Dashboard" },
  { key: "stores", label: "Stores" },
  { key: "users", label: "Users" },
  { key: "followups", label: "Follow-ups" },
  { key: "team", label: "Team & Access" },
  { key: "features", label: "Features" },
  { key: "feature_requests", label: "Feature Payments" },
  { key: "partners", label: "Partners" },
  { key: "coupons", label: "Coupon Codes" },
  { key: "audit", label: "Activity Log" },
  { key: "analytics", label: "Analytics" },
  { key: "bulk_data", label: "Bulk Data" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "profile", label: "My Profile" },
];

function emptyForm() {
  return { name: "", phone: "", pin: "", platformPermissions: ["platform_super_admin"], isActive: true };
}

export default function PlatformTeamPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const load = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true); else setRefreshing(true);
      setError("");
      const data = await platformApi("platform-team");
      setUsers(data.users || []);
    } catch (err) {
      setError(err?.message || "Unable to load team.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return users;
    return users.filter((u) => [u.name, u.phone, u.email].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [users, search]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setSaveError("");
    setModalOpen(true);
  }

  function openEdit(user) {
    setEditing(user);
    setForm({
      name: user.name || "",
      phone: user.phone || "",
      pin: "",
      platformPermissions: Array.isArray(user.platformPermissions) && user.platformPermissions.length ? user.platformPermissions : ["platform_super_admin"],
      isActive: user.isActive !== false,
    });
    setSaveError("");
    setModalOpen(true);
  }

  function togglePerm(key) {
    setForm((s) => {
      let next = new Set(s.platformPermissions || []);
      if (key === "platform_super_admin") {
        if (next.has("platform_super_admin")) next.delete("platform_super_admin");
        else next = new Set(["platform_super_admin"]);
        return { ...s, platformPermissions: [...next] };
      }
      next.delete("platform_super_admin");
      if (next.has(key)) next.delete(key); else next.add(key);
      return { ...s, platformPermissions: [...next] };
    });
  }

  async function save() {
    try {
      setSaving(true);
      setSaveError("");
      if (editing) {
        const body = {
          userId: editing.id,
          name: form.name,
          phone: form.phone,
          platformPermissions: form.platformPermissions,
          isActive: form.isActive,
        };
        if (form.pin.trim()) body.pin = form.pin.trim();
        await platformApi("update-platform-user", { method: "PUT", body });
      } else {
        await platformApi("create-platform-user", {
          method: "POST",
          body: {
            name: form.name,
            phone: form.phone,
            pin: form.pin,
            platformPermissions: form.platformPermissions,
          },
        });
      }
      setModalOpen(false);
      await load(false);
    } catch (err) {
      setSaveError(err?.message || "Unable to save team member.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Team & Access"
        description="Add platform admins and control which sections they can access."
        onRefresh={() => load(false)}
        refreshing={refreshing}
        action={<button type="button" onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"><Plus className="h-4 w-4" />Add team member</button>}
      />

      {error && <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <PlatformSearch value={search} onChange={setSearch} placeholder="Search team members..." />

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="text-left px-5 py-4 font-semibold">Member</th>
                <th className="text-left px-5 py-4 font-semibold">Access</th>
                <th className="text-left px-5 py-4 font-semibold">Status</th>
                <th className="text-right px-5 py-4 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((user) => {
                const perms = Array.isArray(user.platformPermissions) && user.platformPermissions.length ? user.platformPermissions : ["platform_super_admin"];
                const isSuper = user.isSuperAdmin || perms.includes("platform_super_admin");
                return (
                  <tr key={user.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-900">{user.name || "Unnamed"}</div>
                      <div className="text-xs text-slate-400 mt-1">{user.phone || "-"}</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {isSuper ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700"><Shield className="h-3 w-3" />Super Admin</span>
                        ) : (
                          perms.map((p) => <span key={p} className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">{PERMISSION_OPTIONS.find((o) => o.key === p)?.label || p}</span>)
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${user.isActive === false ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
                        {user.isActive === false ? "Disabled" : "Active"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button type="button" onClick={() => openEdit(user)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-medium">
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!filtered.length && <EmptyState text="No team members found." />}
      </div>

      {modalOpen && (
        <Modal
          title={editing ? "Edit team member" : "Add team member"}
          description={editing ? "Update access, phone number, or reset PIN." : "Create a platform admin team member and choose what they can access."}
          onClose={() => !saving && setModalOpen(false)}
          maxWidth="max-w-3xl"
          footer={
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border text-sm bg-secondary text-secondary-foreground" disabled={saving}>Cancel</button>
              <button type="button" onClick={save} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50" disabled={saving}>{saving ? "Saving..." : editing ? "Save changes" : "Create member"}</button>
            </div>
          }
        >
          <div className="space-y-5">
            {saveError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{saveError}</div>}

            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Name</span>
                <input value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} className="mt-1 w-full h-11 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-500" />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Mobile number</span>
                <input value={form.phone} onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))} className="mt-1 w-full h-11 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-500" placeholder="Login mobile number" />
              </label>
            </div>

            <label className="block">
              <span className="text-sm font-medium text-slate-700 flex items-center gap-2"><KeyRound className="h-4 w-4" />{editing ? "Reset PIN (optional)" : "Login PIN (4 digits)"}</span>
              <input value={form.pin} onChange={(e) => setForm((s) => ({ ...s, pin: e.target.value.replace(/\D/g, "").slice(0, 4) }))} className="mt-1 w-full max-w-xs h-11 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-500" placeholder={editing ? "Leave blank to keep current PIN" : "1234"} inputMode="numeric" />
              <span className="mt-1 block text-xs text-slate-400">Team member will sign in using mobile number + this PIN (same as platform login).</span>
            </label>

            {editing && (
              <label className="flex items-center gap-3 text-sm text-slate-700">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((s) => ({ ...s, isActive: e.target.checked }))} className="h-4 w-4 rounded border-slate-300" />
                Account active
              </label>
            )}

            <div>
              <div className="text-sm font-medium text-slate-700 mb-2">Access</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {PERMISSION_OPTIONS.map((opt) => {
                  const checked = (form.platformPermissions || []).includes(opt.key);
                  return (
                    <label key={opt.key} className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-sm cursor-pointer ${checked ? "border-indigo-200 bg-indigo-50/50" : "border-slate-200 bg-white"}`}>
                      <input type="checkbox" checked={checked} onChange={() => togglePerm(opt.key)} className="h-4 w-4 rounded border-slate-300" />
                      <span className="text-slate-800">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-400">Super Admin gets full access. If you uncheck Super Admin, select specific sections.</p>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
