import { toast } from "sonner";
import { fromLocalValue } from "./format";

/* Building and submitting a new record. */
export function createOrderActions({
  setCreateForm,
  creating,
  bookingModes,
  createForm,
  resourcesEnabled,
  setCreating,
  createCustomerId,
  useCreateMembership,
  createResourceIds,
  canAssignStaff,
  createStaffId,
  setCreateOpen,
  loadResources,
  recordCaps,
  openOrder,
  loadOrders,
}) {
  const addCreateItemFromCatalog = (product, qty = 1, selection = null) => {
    const basePrice = Number(product.discountPrice ?? product.price) || 0;

    setCreateForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          name: product.name,
          unitPrice:
            selection?.unitPrice != null
              ? Number(selection.unitPrice)
              : basePrice,
          qty: Math.max(1, Math.trunc(Number(qty) || 1)),
          catalogId: product.id,
          ...(selection?.variantLabel
            ? { variantLabel: selection.variantLabel }
            : {}),
          ...(selection?.variantKey
            ? { variantKey: selection.variantKey }
            : {}),
          ...(selection?.variantOptionIds
            ? { variantOptionIds: selection.variantOptionIds }
            : {}),
          ...(Array.isArray(selection?.addonIds)
            ? { addonIds: selection.addonIds }
            : {}),
          ...(Array.isArray(selection?.addons) && selection.addons.length > 0
            ? { addons: selection.addons }
            : {}),
          ...(selection?.cakeMessage
            ? { cakeMessage: selection.cakeMessage }
            : {}),
        },
      ],
    }));
  };

  const submitCreateOrder = async () => {
    if (creating) return;

    // Bookings and their resources are one feature now.
    if (bookingModes.includes(createForm.mode) && !resourcesEnabled) {
      toast.error(
        "Enable Bookings, Appointments & Resources to create bookings or appointments",
      );
      setCreating(false);
      return;
    }

    const customerName = String(createForm.customer.name || "").trim();

    if (!customerName) {
      toast.error("Customer name is required");
      return;
    }

    if (bookingModes.includes(createForm.mode) && !createForm.scheduledAt) {
      toast.error("Schedule time is required for bookings");
      return;
    }

    try {
      setCreating(true);

      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customer: {
            name: customerName,
            phone: String(createForm.customer.phone || "").trim(),
            address: String(createForm.customer.address || "").trim(),
            tableNumber: String(createForm.customer.tableNumber || "").trim(),
          },
          ...(createCustomerId ? { customerId: createCustomerId } : {}),
          ...(createCustomerId ? { applyMembership: useCreateMembership } : {}),
          mode: createForm.mode || "pickup",
          // A booking may reserve several resources at once. The server
          // keeps the first as the legacy primary id and stores the full
          // list in booking_resources.
          ...(bookingModes.includes(createForm.mode) &&
          createResourceIds.length > 0
            ? {
                resourceId: createResourceIds[0],
                resourceIds: createResourceIds,
              }
            : {}),
          scheduledAt: fromLocalValue(createForm.scheduledAt),
          notes: createForm.notes,
          items: createForm.items.map((item) => ({
            ...item,
            name: String(item.name || "").trim(),
            qty: Math.max(1, Number(item.qty) || 1),
            unitPrice: Math.max(0, Number(item.unitPrice) || 0),
          })),
          ...(canAssignStaff && createStaffId
            ? { assignedStaffId: createStaffId }
            : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create record");
      }

      setCreateOpen(false);
      loadResources();
      toast.success(
        createForm.mode === "booking"
          ? "Booking created"
          : recordCaps.isService
            ? "Appointment created"
            : "Order created",
      );

      /*
       * Open the new record straight from the create response. The list
       * itself is refetched by the filter-driven effect; the old code
       * re-fetched the *unfiltered* list here, which would both discard
       * the active filters and miss a record the current date/status
       * window excludes.
       */
      if (data.order) {
        openOrder(data.order);
      }

      await loadOrders(false);
    } catch (error) {
      console.error("Create order error:", error);
      toast.error(error.message || "Failed to create record");
    } finally {
      setCreating(false);
    }
  };

  return { addCreateItemFromCatalog, submitCreateOrder };
}
