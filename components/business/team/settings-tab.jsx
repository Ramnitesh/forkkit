"use client";

import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import BiometricCard from "@/components/business/team/biometric-card";

export default function SettingsTab({
  teamSettings,
  savingTeamSettings,
  saveTeamSettings,
}) {
  return (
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

      <BiometricCard
        teamSettings={teamSettings}
        savingTeamSettings={savingTeamSettings}
        saveTeamSettings={saveTeamSettings}
      />
    </div>
  );
}
