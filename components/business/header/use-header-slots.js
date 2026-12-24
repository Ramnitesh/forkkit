"use client";

import { useEffect, useState } from "react";

/*
 * Values that pages publish for the header to show.
 */
export default function useHeaderSlots() {
  /*
   * Page subtitle.
   */
  const [subtitle, setSubtitle] = useState(null);

  useEffect(() => {
    setSubtitle(window.__forkkitSubtitle || null);

    const onSubtitle = (event) => setSubtitle(event.detail || null);

    window.addEventListener("forkkit:subtitle", onSubtitle);

    return () => window.removeEventListener("forkkit:subtitle", onSubtitle);
  }, []);

  /*
   * POS actions.
   */
  const [posActions, setPosActions] = useState(null);

  useEffect(() => {
    setPosActions(window.__forkkitPosActions || null);

    const onPosActions = (event) => setPosActions(event.detail || null);

    window.addEventListener("forkkit:pos-actions", onPosActions);

    return () =>
      window.removeEventListener("forkkit:pos-actions", onPosActions);
  }, []);

  /*
   * Header create action.
   */
  const [headerAction, setHeaderAction] = useState(null);

  useEffect(() => {
    setHeaderAction(window.__forkkitHeaderAction || null);

    const onHeaderAction = (event) => setHeaderAction(event.detail || null);

    window.addEventListener("forkkit:header-action", onHeaderAction);

    return () =>
      window.removeEventListener("forkkit:header-action", onHeaderAction);
  }, []);

  /*
   * Header refresh button.
   */
  const [refreshAction, setRefreshAction] = useState(null);

  useEffect(() => {
    setRefreshAction(window.__forkkitHeaderRefresh || null);

    const onRefresh = (event) => setRefreshAction(event.detail || null);

    window.addEventListener("forkkit:header-refresh", onRefresh);

    return () => window.removeEventListener("forkkit:header-refresh", onRefresh);
  }, []);

  return { subtitle, posActions, headerAction, refreshAction };
}
