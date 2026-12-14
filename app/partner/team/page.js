"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus, Users } from "lucide-react";
import { toast } from "sonner";

import DataList from "@/components/common/data-list";
import ErrorAlert from "@/components/common/error-alert";
import FormField from "@/components/common/form-field";
import PageHeader from "@/components/common/page-header";
import SelectField from "@/components/common/select-field";
import StatusBadge, { statusTone } from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";

import { partnerApi, getStoredPartner } from "@/components/partner/partnerApi";
import { PhoneInput } from "@/components/ui/phone-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";

const TYPE_LABELS = { partner: "Partner", manager: "Manager", agent: "Agent" };

const columns = [
  { key: "name", header: "Name", cell: (member) => <span className="font-medium text-foreground">{member.name || "-"}</span> },
  { key: "role", header: "Role", cell: (member) => TYPE_LABELS[member.accountType] || member.accountType },
  { key: "phone", header: "Phone", cell: (member) => member.phone },
  { key: "code", header: "Referral code", cell: (member) => <span className="font-mono text-xs">{member.referralCode}</span> },
  {
    key: "status",
    header: "Status",
    cell: (member) => (
      <StatusBadge tone={statusTone(member.status)} className="capitalize">
        {String(member.status || "").replace("_", " ")}
      </StatusBadge>
    ),
  },
];

export default function PartnerTeamPage() {
  const [team, setTeam] = useState(null);
  const [canRecruit, setCanRecruit] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    accountType: "agent",
    name: "",
    phone: "",
    email: "",
  });
  const [saving, setSaving] = useState(false);

  const account = getStoredPartner();

  const load = useCallback(async () => {
    try {
      const data = await partnerApi("team");

      setTeam(data.team || []);
      setCanRecruit(Boolean(data.canRecruit));
    } catch (err) {
      setError(err?.message || "Unable to load your team.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (event) => {
    event.preventDefault();

    setSaving(true);
    setError("");

    try {
      await partnerApi("team", {
        method: "POST",
        body: {
          accountType: form.accountType,
          name: form.name,
          phone: form.phone,

        },
      });

      setForm({
        accountType: form.accountType,
        name: "",
        phone: "",
      });
      toast.success("Team member added. Share their referral code with them.");
      await load();
    } catch (err) {
      setError(err?.message || "Could not add the team member.");
    } finally {
      setSaving(false);
    }
  };

  /* Partner and team-manager roles both build a team. An agent does not
   * (the server enforces the same rule). */
  const canAddManagers = Boolean(account && account.accountType !== "agent");
  const roles = [["agent", "Agent"], ...(canAddManagers ? [["manager", "Manager"]] : [])];
  const { pageRows, pagination } = useClientPagination(team || []);

  return (
    <div>
      <PageHeader
        title="Team"
        description="Recruit managers and agents. Each member gets their own referral code. A store owner who joined as a partner can build a team the same way."
      />

      {canRecruit && (
        <Card className="mb-4 p-4 shadow-none sm:p-5">
          <AsyncSubmitForm onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto]">
            <SelectField
              form
              label="Role"
              value={form.accountType}
              onChange={(accountType) => setForm((p) => ({ ...p, accountType }))}
              options={roles}
            />

            <FormField label="Name" htmlFor="team-name">
              <Input id="team-name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </FormField>

            <FormField label="Phone" htmlFor="team-phone">
              <PhoneInput id="team-phone" value={form.phone} onChange={(phone) => setForm((p) => ({ ...p, phone }))} />
            </FormField>

            <Button type="submit" disabled={saving}>
              <UserPlus className="h-4 w-4" />
              Add
            </Button>
          </AsyncSubmitForm>
        </Card>
      )}

      {/* With no list to show, DataList reports the error itself. */}
      {!team?.length && <ErrorAlert>{error}</ErrorAlert>}

      <DataList
        columns={columns}
        rows={pageRows}
        loading={!team && !error}
        error={team?.length ? error : undefined}
        pagination={pagination}
        itemLabel="members"
        empty={{ icon: Users, title: "Your team is empty" }}
      />
    </div>
  );
}
