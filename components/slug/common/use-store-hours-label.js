"use client";

/* Today's opening hours and what can be ordered or booked right now. */

import { useEffect, useState } from "react";
import {
  formatTimeShort,
  getBusinessStatusLabel,
  getDayHoursDetail,
  isDayOpenAllDay,
} from "@/lib/business/business-hours";
import { storeNow } from "@/lib/core/store-time.mjs";

export function useStoreHoursLabel({ businessHours, canBook, recordCapabilities }) {
  const [hoursLabel, setHoursLabel] = useState("");

  useEffect(() => {
    if (!businessHours || typeof businessHours !== "object") {
      setHoursLabel("");

      return undefined;
    }

    const refresh = () => {
      const now = storeNow();

      if (isDayOpenAllDay(businessHours, now)) {
        setHoursLabel("Open 24 hours");

        return;
      }

      const status = getBusinessStatusLabel(businessHours, now);
      const todaySegments = getDayHoursDetail(businessHours, now).segments;
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const toMinutes = (time) => {
        const [hours, minutes] = String(time || "")
          .split(":")
          .map(Number);

        return hours * 60 + minutes;
      };
      const onBreak = todaySegments.some(
        (segment) =>
          segment.type === "break" &&
          currentMinutes >= toMinutes(segment.open) &&
          currentMinutes < toMinutes(segment.close),
      );

      const availableOptions = [];

      if (recordCapabilities.hasOrders) {
        availableOptions.push(onBreak ? "orders" : "pre-orders");
      }

      if (canBook) {
        availableOptions.push(
          recordCapabilities.isService ? "appointments" : "bookings",
        );
      }

      const availabilityLabel =
        availableOptions.length > 1
          ? `${availableOptions[0][0].toUpperCase()}${availableOptions[0].slice(1)} and ${availableOptions.slice(1).join(", ")} available`
          : availableOptions[0]
            ? `${availableOptions[0][0].toUpperCase()}${availableOptions[0].slice(1)} available`
            : "";

      if (onBreak || status.state === "break") {
        setHoursLabel(
          `On Break${availabilityLabel ? ` · ${availabilityLabel}` : ""}`,
        );

        return;
      }

      if (status.state !== "open") {
        setHoursLabel(
          `Closed${availabilityLabel ? ` · ${availabilityLabel}` : ""}`,
        );

        return;
      }

      const firstOpen = todaySegments.reduce(
        (earliest, segment) =>
          segment.open && (!earliest || segment.open < earliest)
            ? segment.open
            : earliest,
        "",
      );
      const lastClose = todaySegments.reduce(
        (latest, segment) =>
          segment.close && (!latest || segment.close > latest)
            ? segment.close
            : latest,
        "",
      );

      setHoursLabel(
        firstOpen && lastClose
          ? `Open now · ${formatTimeShort(firstOpen)} – ${formatTimeShort(lastClose)}`
          : "Open now",
      );
    };

    refresh();

    const timer = setInterval(refresh, 60 * 1000);

    return () => clearInterval(timer);
  }, [
    businessHours,
    canBook,
    recordCapabilities.hasOrders,
    recordCapabilities.isService,
  ]);

  return hoursLabel;
}
