import { toast } from "sonner";
import { getRecordKind } from "@/lib/auth/record-access";

/* Deleting a record. */
export function createRecordDelete({
  deleting,
  setConfirmDelete,
  deleteInFlight,
  setDeleting,
  confirmDelete,
  loadOrders,
}) {
  const closeConfirmDelete = () => {
    if (deleting) return;

    setConfirmDelete({ open: false, order: null });
  };

  const handleConfirmDelete = async (orderId) => {
    if (!orderId || deleteInFlight.current) return;

    deleteInFlight.current = true;
    setDeleting(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/orders/${orderId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        // Surface the specific API error so the user knows why deletion failed
        const apiError = data?.error || "Delete failed";
        throw new Error(apiError);
      }

      const wasBooking = getRecordKind(confirmDelete.order) === "booking";

      setConfirmDelete({ open: false, order: null });

      toast.success(wasBooking ? "Booking deleted" : "Order deleted");
      loadOrders(false);
    } catch (error) {
      console.error("Order delete error:", error);
      // Show the specific API error message to help the user understand why
      // deletion may have failed (e.g., issued invoice, completed status, wallet payments)
      toast.error(error.message || "Failed to delete order");
    } finally {
      deleteInFlight.current = false;
      setDeleting(false);
    }
  };

  return { closeConfirmDelete, handleConfirmDelete };
}
