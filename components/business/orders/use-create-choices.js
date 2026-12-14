"use client";

import { useState } from "react";

/* Customer, staff, resource and membership choices for a new record. */
export function useCreateChoices() {
  // Customer directory search (create + edit customer picker).
  const [customerQuery, setCustomerQuery] = useState("");

  const [customerResults, setCustomerResults] = useState([]);

  const [customerSearching, setCustomerSearching] = useState(false);

  const [customerPickerFor, setCustomerPickerFor] = useState(null);

  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);

  // Selected staff member on the create form / detail draft.
  const [createStaffId, setCreateStaffId] = useState("");

  // Resources chosen on the create form / detail draft (bookings only).
  // A booking may reserve several resources at once.
  const [createResourceIds, setCreateResourceIds] = useState([]);

  // Linked customer id (create form) + availability advisory.
  const [createCustomerId, setCreateCustomerId] = useState(null);

  const [createAvailability, setCreateAvailability] = useState(null);

  const [availabilityChecking, setAvailabilityChecking] = useState(false);

  /*
   * POS membership consent - opt-in off by default. When a linked
   * directory customer has an active membership, the owner may choose
   * to deduct the discount from the member's balance.
   */
  const [useCreateMembership, setUseCreateMembership] = useState(false);

  const [createCustomerMembership, setCreateCustomerMembership] =
    useState(null);

  return {
    customerQuery,
    setCustomerQuery,
    customerResults,
    setCustomerResults,
    customerSearching,
    setCustomerSearching,
    customerPickerFor,
    setCustomerPickerFor,
    customerPickerOpen,
    setCustomerPickerOpen,
    createStaffId,
    setCreateStaffId,
    createResourceIds,
    setCreateResourceIds,
    createCustomerId,
    setCreateCustomerId,
    createAvailability,
    setCreateAvailability,
    availabilityChecking,
    setAvailabilityChecking,
    useCreateMembership,
    setUseCreateMembership,
    createCustomerMembership,
    setCreateCustomerMembership,
  };
}
