"use client";

import { useMemo } from "react";
import { buildStageStatusMap } from "@/lib/orders/order-status-config";

/* The rows shown for the open stage. */
export function useVisibleOrders({ orders, typeFilter, getRecordType, paymentFilter, stages, activeStage }) {
  // ============================================================
  // FILTERED RECORDS
  // ============================================================

  /*
   * Date, stage, status, type, search and payment are applied by the API.
   * The record-type and payment splits are re-applied locally as a cheap
   * safety net, but they no longer decide how many rows the server sends.
   */
  const filteredOrders = useMemo(() => {
    let result = orders;

    if (typeFilter !== "all") {
      result = result.filter((order) => getRecordType(order) === typeFilter);
    }

    if (paymentFilter) {
      // Mirror the server's pay clause exactly, so a stale/in-flight page
      // can never show a row the selected payment filter excludes.
      result = result.filter((order) => {
        const status = String(order?.paymentStatus || "unpaid")
          .trim()
          .toLowerCase();

        return paymentFilter === "paid" ? status === "paid" : status !== "paid";
      });
    }

    return result;
  }, [orders, typeFilter, paymentFilter]);

  const activeStageDef = useMemo(
    () => stages.find((stage) => stage.key === activeStage) || null,
    [stages, activeStage],
  );

  const stageStatusMap = useMemo(() => buildStageStatusMap(stages), [stages]);

  /*
   * The active stage's rows. The server already filters to the stage, so
   * this is normally the whole page; the local pass keeps the empty state
   * and the table in step if an older response is still in flight.
   */
  const stageOrders = useMemo(() => {
    if (!activeStageDef) return filteredOrders;

    if (activeStageDef.orphan) {
      return filteredOrders.filter((order) => {
        const status = String(order?.status || "")
          .trim()
          .toLowerCase();

        return !stageStatusMap[status];
      });
    }

    const statuses = new Set(activeStageDef.statuses || []);

    return filteredOrders.filter((order) =>
      statuses.has(
        String(order?.status || "")
          .trim()
          .toLowerCase(),
      ),
    );
  }, [filteredOrders, activeStageDef, stageStatusMap]);

  return { activeStageDef, stageOrders };
}
