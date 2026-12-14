"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Shield, Users } from "lucide-react";

import PageHeader from "@/components/common/page-header";
import SearchInput from "@/components/common/search-input";
import DataList from "@/components/common/data-list";
import ErrorAlert from "@/components/common/error-alert";
import FormField from "@/components/common/form-field";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Modal from "@/components/ui/modal";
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
  return { name: "", phone: "", platformPermissions: ["platform_super_admin"], isActive: true };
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
        await platformApi("update-platform-user", { method: "PUT", body });
      } else {
        await platformApi("create-platform-user", {
          method: "POST",
          body: {
            name: form.name,
            phone: form.phone,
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

  const { pageRows, pagination } = useClientPagination(filtered, search.trim());

  const columns = [
    {
      key: "member",
      header: "Member",
      cell: (user) => (
        <>
          <div className="font-medium text-foreground">{user.name || "Unnamed"}</div>
          <div className="mt-1 text-xs text-muted-foreground">{user.phone || "-"}</div>
        </>
      ),
    },
    {
      key: "access",
      header: "Access",
      cell: (user) => {
        const perms = Array.isArray(user.platformPermissions) && user.platformPermissions.length ? user.platformPermissions : ["platform_super_admin"];
        const isSuper = user.isSuperAdmin || perms.includes("platform_super_admin");
        return (
          <div className="flex flex-wrap gap-1.5">
            {isSuper ? (
              <StatusBadge tone="primary"><Shield className="h-3 w-3" />Super Admin</StatusBadge>
            ) : (
              perms.map((p) => <StatusBadge key={p}>{PERMISSION_OPTIONS.find((o) => o.key === p)?.label || p}</StatusBadge>)
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (user) => (
        <StatusBadge tone={user.isActive === false ? "danger" : "success"}>{user.isActive === false ? "Disabled" : "Active"}</StatusBadge>
      ),
    },
    {
      key: "action",
      header: "Action",
      className: "text-right",
      cell: (user) => (
        <Button type="button" variant="secondary" size="sm" onClick={() => openEdit(user)}>
          <Pencil className="h-3.5 w-3.5" /> Edit
        </Button>
      ),
    },
  ];

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Team & Access"
        description="Add platform admins and control which sections they can access."
        onRefresh={() => load(false)}
        refreshing={refreshing}
        actions={<Button type="button" onClick={openCreate}><Plus className="h-4 w-4" />Add team member</Button>}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <SearchInput value={search} onChange={setSearch} placeholder="Search team members..." label="Search team" className="mb-4 max-w-xl" />

      <DataList
        columns={columns}
        rows={pageRows}
        rowActions={(user) => [{ label: "Edit", icon: Pencil, onSelect: () => openEdit(user) }]}
        loading={loading}
        pagination={pagination}
        itemLabel="members"
        empty={{ icon: Users, title: "No team members found", description: search.trim() ? "Try a different search." : undefined }}
      />

      {modalOpen && (
        <Modal
          title={editing ? "Edit team member" : "Add team member"}
          description={editing ? "Update access, phone number, or account status." : "Create a platform admin team member. They sign in with a phone verification code."}
          onClose={() => !saving && setModalOpen(false)}
          maxWidth="max-w-3xl"
          onSave={save}
          saving={saving}
          saveLabel={editing ? "Save changes" : "Create member"}
        >
          <div className="space-y-5">
            <ErrorAlert>{saveError}</ErrorAlert>

            <div className="grid sm:grid-cols-2 gap-4">
              <FormField label="Name" htmlFor="member-name">
                <Input id="member-name" value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} />
              </FormField>
              <FormField label="Mobile number" htmlFor="member-phone">
                <Input id="member-phone" value={form.phone} onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))} placeholder="Login mobile number" />
              </FormField>
            </div>

            {editing && (
              <label className="flex items-center gap-3 text-sm text-foreground">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((s) => ({ ...s, isActive: e.target.checked }))} className="h-4 w-4 rounded border-border" />
                Account active
              </label>
            )}

            <div>
              <div className="text-sm font-medium text-foreground mb-2">Access</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {PERMISSION_OPTIONS.map((opt) => {
                  const checked = (form.platformPermissions || []).includes(opt.key);
                  return (
                    <label key={opt.key} className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-sm cursor-pointer ${checked ? "border-primary/30 bg-primary/10" : "border-border bg-card"}`}>
                      <input type="checkbox" checked={checked} onChange={() => togglePerm(opt.key)} className="h-4 w-4 rounded border-border" />
                      <span className="text-foreground">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Super Admin gets full access. If you uncheck Super Admin, select specific sections.</p>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
