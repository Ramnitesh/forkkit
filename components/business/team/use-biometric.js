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
    addDevice: (form) =>
      run(() => call("/devices", "POST", form), () => "Device added"),
    removeDevice: (id) =>
      run(() => call(`/devices/${id}`, "DELETE"), () => "Device removed"),
    toggleDevice: (id, isActive) =>
      run(() => call(`/devices/${id}`, "PATCH", { isActive })),
    savePin: (userId, biometricPin) =>
      run(
        () => call("/pins", "PATCH", { userId, biometricPin }),
        (r) =>
          r.replayed ? `Saved. ${r.replayed} earlier punches applied` : "Saved",
      ),
  };
}
