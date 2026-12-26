"use client";

import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTenantStore } from "@/lib/business/tenant-store";
import { BIOMETRIC_ATTENDANCE_KEY } from "@/lib/business/modules";
import { FEATURE_DETAILS_PARAM } from "@/lib/growth/feature-upgrade";
import BiometricCard from "@/components/business/team/biometric-card";
import IncentiveCard from "@/components/business/team/incentive-card";

export default function SettingsTab({
  teamSettings,
  savingTeamSettings,
  saveTeamSettings,
}) {
  const hasBiometric = useTenantStore(
    (state) =>
      Array.isArray(state.tenant?.enabledModules) &&
      state.tenant.enabledModules.includes(BIOMETRIC_ATTENDANCE_KEY),
  );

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

      <IncentiveCard
        role="staff"
        teamSettings={teamSettings}
        savingTeamSettings={savingTeamSettings}
        saveTeamSettings={saveTeamSettings}
      />

      <IncentiveCard
        role="manager"
        teamSettings={teamSettings}
        savingTeamSettings={savingTeamSettings}
        saveTeamSettings={saveTeamSettings}
      />

      {hasBiometric ? (
        <BiometricCard
          teamSettings={teamSettings}
          savingTeamSettings={savingTeamSettings}
          saveTeamSettings={saveTeamSettings}
        />
      ) : (
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold">Fingerprint attendance</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Staff punch in on a fingerprint device at your outlet. Enable
              this feature to connect ZKTeco or eSSL devices.
            </p>
          </div>
          <Button asChild>
            <Link
              href={`/business/features?${FEATURE_DETAILS_PARAM}=${BIOMETRIC_ATTENDANCE_KEY}`}
            >
              Enable feature
            </Link>
          </Button>
        </Card>
      )}
    </div>
  );
}
