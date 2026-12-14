import { hasBookingWorkflow, CUSTOM_STATUS_PREFIX } from "@/lib/orders/order-status-config";
import { resolveReturnSettings } from "@/lib/business/return-settings";

/* Editing the order and booking status workflows, and returns. */
export function createStatusWorkflowActions({
  t,
  setBusinessField,
  statusConfig,
  statusLabelDrafts,
  setStatusLabelDrafts,
}) {
  const workflows = [
    {
      kind: "orders",
      title: "Order workflow",
      note: "Pickup, delivery and dine-in records.",
    },
    ...(hasBookingWorkflow(t?.template)
      ? [
          {
            kind: "bookings",
            title: "Booking workflow",
            note: "Bookings, appointments and reservations.",
          },
        ]
      : []),
  ];

  const writeStatusConfig = (kind, rows) =>
    /*
     * Writes only the kind being edited over the STORED settings, never the
     * resolved config - baking resolved template defaults into the row would
     * stop them following a later change to the business type.
     */
    setBusinessField("orderStatusSettings", {
      ...(t?.orderStatusSettings || {}),
      [kind]: rows,
    });

  const renameStep = (kind, key, label) =>
    writeStatusConfig(
      kind,
      (statusConfig[kind] || []).map((row) =>
        row.key === key ? { ...row, label } : row,
      ),
    );

  const statusLabelDraftKey = (kind, key) => `${kind}:${key}`;

  const statusLabelValue = (kind, row) =>
    statusLabelDrafts[statusLabelDraftKey(kind, row.key)] ?? row.label;

  const updateStatusLabelDraft = (kind, key, value) =>
    setStatusLabelDrafts((prev) => ({
      ...prev,
      [statusLabelDraftKey(kind, key)]: value,
    }));

  const clearStatusLabelDraft = (kind, key) =>
    setStatusLabelDrafts((prev) => {
      const next = { ...prev };

      delete next[statusLabelDraftKey(kind, key)];

      return next;
    });

  const moveStep = (kind, index, direction) => {
    const rows = [...(statusConfig[kind] || [])];
    const target = index + direction;

    if (target < 0 || target >= rows.length) return;

    [rows[index], rows[target]] = [rows[target], rows[index]];

    writeStatusConfig(kind, rows);
  };

  const toggleStep = (kind, index, enabled) =>
    writeStatusConfig(
      kind,
      (statusConfig[kind] || []).map((row, i) =>
        i === index ? { ...row, enabled } : row,
      ),
    );

  /*
   * Owner-added steps are stored in the same workflow list as the built-in
   * steps. They get a `custom_*` key so every consumer can validate and render
   * them as real statuses instead of a one-off label in this screen.
   */
  const addStep = (kind) => {
    const rows = statusConfig[kind] || [];
    const base = `${CUSTOM_STATUS_PREFIX}${kind === "bookings" ? "booking_status" : "order_status"}`;
    let key = base;
    let suffix = 2;

    while (rows.some((row) => row.key === key)) {
      key = `${base}_${suffix}`;
      suffix += 1;
    }

    writeStatusConfig(kind, [
      ...rows,
      {
        key,
        label: kind === "bookings" ? "New booking status" : "New status",
        enabled: true,
        custom: true,
      },
    ]);
  };

  const removeStep = (kind, index) => {
    const row = (statusConfig[kind] || [])[index];

    if (!row?.custom) return;

    writeStatusConfig(
      kind,
      (statusConfig[kind] || []).filter((_, i) => i !== index),
    );
  };

  const resetWorkflow = (kind) => {
    /*
     * Reset REMOVES the stored override for the kind rather than writing the
     * resolved list back, so the kind follows the template's defaults again
     * from then on.
     */
    const stored = { ...(t?.orderStatusSettings || {}) };

    delete stored[kind];

    setStatusLabelDrafts({});
    setBusinessField("orderStatusSettings", stored);
  };

  /*
   * Return policy. Resolved through the shared helper so the form and the
   * storefront agree on the defaults, and so a partially-written value is
   * completed rather than sent half-formed.
   */
  const returnSettings = resolveReturnSettings(t || {});

  const setReturnSettings = (patch) =>
    setBusinessField("returnSettings", { ...returnSettings, ...patch });

  return {
    workflows,
    renameStep,
    statusLabelValue,
    updateStatusLabelDraft,
    clearStatusLabelDraft,
    moveStep,
    toggleStep,
    addStep,
    removeStep,
    resetWorkflow,
    returnSettings,
    setReturnSettings,
  };
}
