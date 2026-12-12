"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { token } from "@/components/business/team/helpers";

export default function useSelfAttendance() {
  /* staff self-service */
  const [self, setSelf] = useState(null);
  const [selfBusy, setSelfBusy] = useState(null);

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

  return {
    self,
    selfBusy,
    loadSelf,
    selfCheck,
  };
}
