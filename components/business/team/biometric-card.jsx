"use client";

import { useState } from "react";
import { Fingerprint, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import StatusBadge from "@/components/common/status-badge";
import useBiometric from "@/components/business/team/use-biometric";

function PinRow({ member, onSave }) {
  const [pin, setPin] = useState(member.biometricPin || "");
  const changed = pin.trim() !== (member.biometricPin || "");

  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-sm">{member.name}</span>
      <Input
        className="w-24"
        value={pin}
        placeholder="ID"
        aria-label={`Fingerprint ID for ${member.name}`}
        onChange={(e) => setPin(e.target.value)}
      />
      <Button size="sm" disabled={!changed} onClick={() => onSave(member.id, pin.trim())}>
        Save
      </Button>
    </div>
  );
}

export default function BiometricCard({
  teamSettings,
  savingTeamSettings,
  saveTeamSettings,
}) {
  const bio = useBiometric();
  const host = typeof window === "undefined" ? "" : window.location.hostname;
  const [form, setForm] = useState({ name: "", serialNumber: "" });

  const add = async () => {
    if (await bio.addDevice(form)) setForm({ name: "", serialNumber: "" });
  };

  return (
    <Card className="space-y-5 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Fingerprint className="h-4 w-4 text-primary" />
            Fingerprint attendance
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            ZKTeco / eSSL devices send each punch here. The first punch of the
            day is check-in, the latest is check-out. When this is on, staff
            can no longer check in from their own login.
          </p>
        </div>

        <Switch
          checked={Boolean(teamSettings.requireBiometric)}
          disabled={savingTeamSettings}
          onCheckedChange={(checked) =>
            saveTeamSettings({ requireBiometric: checked })
          }
          aria-label="Require fingerprint device for attendance"
        />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Devices</h3>

        {bio.devices.map((d) => (
          <div key={d.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{d.name}</div>
              <div className="truncate text-xs text-muted-foreground">
                {d.serialNumber}
                {d.outletName ? ` · ${d.outletName}` : ""} ·{" "}
                {d.lastSeenAt
                  ? `last seen ${new Date(d.lastSeenAt).toLocaleString()}`
                  : "never connected"}
              </div>
            </div>
            <Button size="sm" variant="secondary" asChild>
              <label className="cursor-pointer">
                Import file
                <input
                  type="file"
                  accept=".dat,.txt,.csv"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) await bio.importFile(d.id, await file.text());
                  }}
                />
              </label>
            </Button>
            <StatusBadge tone={d.active ? "success" : "neutral"}>
              {d.active ? "Active" : "Paused"}
            </StatusBadge>
            <Switch
              checked={d.active}
              onCheckedChange={(v) => bio.toggleDevice(d.id, v)}
              aria-label={`Pause ${d.name}`}
            />
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Remove ${d.name}`}
              onClick={() => bio.removeDevice(d.id)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}

        <div className="flex flex-wrap gap-2">
          <Input
            className="min-w-32 flex-1"
            placeholder="Device name (e.g. Front door)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            className="min-w-32 flex-1"
            placeholder="Serial number"
            value={form.serialNumber}
            onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
          />
          <Button onClick={add} disabled={!form.name || !form.serialNumber}>
            Add device
          </Button>
        </div>

        <div className="space-y-1 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">
            Point the device at Indocia (the device does this, not this page)
          </p>
          <p>
            On the device: Menu &gt; Comm. &gt; Cloud Server Setting (or ADMS).
          </p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>
              Server address: <b className="text-foreground">{host || "your Indocia domain"}</b>{" "}
              (no https://)
            </li>
            <li>
              Server port: <b className="text-foreground">80</b> (443 only if the
              device supports HTTPS)
            </li>
            <li>Enable domain name: on</li>
          </ul>
          <p>
            USB-only models (for example ZKTeco LX50) cannot connect: export
            attendance to a USB drive and use Import file on the device above.
          </p>
          <p>
            Then enrol each person&apos;s finger and enter the same user ID
            under Fingerprint IDs below. A device shows &quot;last seen&quot;
            here once it connects.
          </p>
          <Button size="sm" variant="secondary" onClick={bio.reload}>
            Check connection
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Fingerprint IDs</h3>
        {bio.members.map((m) => (
          <PinRow key={`${m.id}:${m.biometricPin || ""}`} member={m} onSave={bio.savePin} />
        ))}
        {bio.unmatched.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Punches from unassigned IDs are saved and applied once you assign
            them: {bio.unmatched.map((u) => `${u.pin} (${u.punches})`).join(", ")}.
          </p>
        )}
      </div>
    </Card>
  );
}
