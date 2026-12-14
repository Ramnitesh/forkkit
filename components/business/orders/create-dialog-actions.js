/* Opening the create dialog and picking a customer. */
export function createDialogActions({
  setCreateForm,
  recordCaps,
  setCreateCustomerId,
  setCreateCustomerMembership,
  setUseCreateMembership,
  setCreateStaffId,
  setCreateResourceIds,
  setCreateAvailability,
  setCustomerQuery,
  setCustomerResults,
  setCreateOpen,
  customerPickerFor,
  setCustomerPickerOpen,
}) {
  const openCreateDialog = () => {
    setCreateForm({
      customer: { name: "", phone: "", address: "", tableNumber: "" },
      mode: recordCaps.isService ? "appointment" : "pickup",
      scheduledAt: "",
      notes: "",
      items: [],
    });

    setCreateCustomerId(null);
    setCreateCustomerMembership(null);
    setUseCreateMembership(false);
    setCreateStaffId("");
    setCreateResourceIds([]);
    setCreateAvailability(null);
    setCustomerQuery("");
    setCustomerResults([]);

    setCreateOpen(true);
  };

  /**
   * Open the create form already pointed at a resource. The form still
   * lets the owner pick the customer, time and optional service/items;
   * the booking is linked to the resource before it opens.
   */
  const openCreateBookingForResource = (resource) => {
    openCreateDialog();

    setCreateForm((prev) => ({
      ...prev,
      mode: recordCaps.isService ? "appointment" : "booking",
      customer: {
        ...prev.customer,
        tableNumber: resource?.name || "",
      },
    }));

    setCreateResourceIds(resource?.id ? [resource.id] : []);
  };

  /**
   * Handle a customer selected from the directory picker on the create
   * form. Fills the name/phone fields
   * and keeps the linked customer id so the record is stored against
   * the directory entry.
   */
  const applyCustomerPick = (customer) => {
    if (!customer) return;

    if (customerPickerFor === "create") {
      setCreateForm((prev) => ({
        ...prev,
        customer: {
          ...prev.customer,
          name: customer.name || "",
          phone: customer.phone || "",
        },
      }));
      setCreateCustomerId(customer.id);
      setUseCreateMembership(false);

      /*
       * Load the linked customer's active membership so the POS counter
       * can offer the "Apply membership discount" toggle.
       */
      const token = localStorage.getItem("indocia-token");

      fetch(
        `/api/business/membership?customerId=${encodeURIComponent(customer.id)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          setCreateCustomerMembership(data?.membership || null);
        })
        .catch(() => setCreateCustomerMembership(null));
    }

    setCustomerPickerOpen(false);
    setCustomerQuery("");
    setCustomerResults([]);
  };

  const removeCreateItem = (index) => {
    setCreateForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  return { openCreateBookingForResource, applyCustomerPick, removeCreateItem };
}
