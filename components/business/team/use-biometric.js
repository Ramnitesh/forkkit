"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { token } from "@/components/business/team/helpers";

const BASE = "/api/business/team/biometric";

async function call(path, method, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token()}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(payload.error || "Something went wrong");

  return payload;
}

export default function useBiometric() {
  const [devices, setDevices] = useState([]);
  const [members, setMembers] = useState([]);
  const [unmatched, setUnmatched] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [d, p] = await Promise.all([
        call("/devices", "GET"),
        call("/pins", "GET"),
      ]);

      setDevices(d.devices || []);
      setMembers(p.members || []);
      setUnmatched(p.unmatched || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /* Runs an action, then reloads; returns true when it worked. */
  const run = async (fn, message) => {
    try {
      const result = await fn();
      if (message) toast.success(message(result));
      await load();
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    }
  };

  return {
    devices,
    members,
    unmatched,
    loading,
    reload: load,
    addDevice: (form) =>
      run(() => call("/devices", "POST", form), () => "Device added"),
    removeDevice: (id) =>
      run(() => call(`/devices/${id}`, "DELETE"), () => "Device removed"),
    toggleDevice: (id, isActive) =>
      run(() => call(`/devices/${id}`, "PATCH", { isActive })),
    /* Sends an exported attendance file in slices; returns the totals. */
    importFile: async (deviceId, text) => {
      const lines = String(text || "").split(/\r?\n/).filter((l) => l.trim());
      const total = { read: 0, stored: 0, duplicates: 0, unmatched: 0 };

      try {
        for (let i = 0; i < lines.length; i += 2000) {
          const r = await call(`/devices/${deviceId}/import`, "POST", {
            punchFile: lines.slice(i, i + 2000).join("\n"),
          });
          for (const k of Object.keys(total)) total[k] += r[k] || 0;
        }
        toast.success(
          `${total.stored} new punches imported` +
            (total.unmatched ? `, ${total.unmatched} for IDs not assigned yet` : ""),
        );
        await load();
        return total;
      } catch (error) {
        toast.error(error.message);
        return null;
      }
    },
    savePin: (userId, biometricPin) =>
      run(
        () => call("/pins", "PATCH", { userId, biometricPin }),
        (r) =>
          r.replayed ? `Saved. ${r.replayed} earlier punches applied` : "Saved",
      ),
  };
}
