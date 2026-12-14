"use client";

import { useState } from "react";
import { toast } from "sonner";
import { DEFAULT_TEAM_SETTINGS, resolveTeamSettings } from "@/lib/business/team-settings";
import { token } from "@/components/business/team/helpers";

export default function useTeamSettings() {
  /* storefront preference */
  const [teamSettings, setTeamSettings] = useState({
    ...DEFAULT_TEAM_SETTINGS,
  });
  const [savingTeamSettings, setSavingTeamSettings] = useState(false);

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

  return {
    teamSettings,
    setTeamSettings,
    savingTeamSettings,
    saveTeamSettings,
  };
}
