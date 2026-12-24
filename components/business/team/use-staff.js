"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { today } from "@/components/business/team/constants";
import { token } from "@/components/business/team/helpers";

export default function useStaff(onAttendanceSaved) {
  /* shifts + attendance */
  const [staffData, setStaffData] = useState(null);
  const [date, setDate] = useState(today());
  const [shiftFor, setShiftFor] = useState(null);
  const [shiftForm, setShiftForm] = useState({
    dayOfWeek: 1,
    startTime: "09:00",
    endTime: "18:00",
  });
  const [overrideFor, setOverrideFor] = useState(null);
  const [overrideForm, setOverrideForm] = useState({
    status: "present",
    checkIn: "",
    checkOut: "",
    note: "",
  });
  const [savingOverride, setSavingOverride] = useState(false);

  const loadStaff = useCallback(async (forDate) => {
    try {
      const res = await fetch(
        `/api/business/staff?date=${encodeURIComponent(forDate)}`,
        { headers: { Authorization: `Bearer ${token()}` } },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load staff");

      setStaffData(payload);
    } catch (error) {
      toast.error(error.message);
    }
  }, []);

  /* ---------------- shifts + attendance actions ---------------- */

  const addShift = async () => {
    if (!shiftFor) return;

    try {
      const res = await fetch("/api/business/staff/shifts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ userId: shiftFor.id, ...shiftForm }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to add shift");

      toast.success("Shift added");
      setShiftFor(null);
      loadStaff(date);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const deleteShift = async (shiftId) => {
    try {
      const res = await fetch(
        `/api/business/staff/shifts?id=${encodeURIComponent(shiftId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token()}` },
        },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      loadStaff(date);
      onAttendanceSaved?.();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const markAttendance = async (member, status, times = {}) => {
    try {
      const res = await fetch("/api/business/staff/attendance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({ userId: member.id, date, status, ...times }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      loadStaff(date);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openOverride = (member) => {
    const a = (staffData.attendance || []).find((x) => x.userId === member.id);

    setOverrideForm({
      status: a?.status || "present",
      checkIn: a?.checkIn || "",
      checkOut: a?.checkOut || "",
      note: a?.note || "",
    });

    setOverrideFor(member);
  };

  const saveOverride = async () => {
    if (!overrideFor) return;

    setSavingOverride(true);

    try {
      const res = await fetch("/api/business/staff/attendance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          userId: overrideFor.id,
          date,
          status: overrideForm.status,
          checkIn: overrideForm.checkIn || undefined,
          checkOut: overrideForm.checkOut || undefined,
          note: overrideForm.note.trim() || undefined,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to save");

      toast.success("Attendance updated");
      setOverrideFor(null);
      loadStaff(date);
      onAttendanceSaved?.();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingOverride(false);
    }
  };

  const attendanceFor = (userId) =>
    (staffData?.attendance || []).find((a) => a.userId === userId);

  const shiftsFor = (userId, dayOfWeek) =>
    (staffData?.shifts || []).filter(
      (s) => s.userId === userId && s.dayOfWeek === dayOfWeek,
    );

  const shiftCount = useMemo(
    () =>
      Object.fromEntries(
        (staffData?.staff || []).map((m) => [
          m.id,
          (staffData?.shifts || []).filter((s) => s.userId === m.id).length,
        ]),
      ),
    [staffData],
  );

  return {
    staffData,
    date,
    setDate,
    shiftFor,
    setShiftFor,
    shiftForm,
    setShiftForm,
    overrideFor,
    setOverrideFor,
    overrideForm,
    setOverrideForm,
    savingOverride,
    loadStaff,
    addShift,
    deleteShift,
    markAttendance,
    openOverride,
    saveOverride,
    attendanceFor,
    shiftsFor,
    shiftCount,
  };
}
