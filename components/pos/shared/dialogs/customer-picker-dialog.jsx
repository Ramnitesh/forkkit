"use client";

import { useEffect, useState } from "react";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  Loader2,
  MapPin,
  Search,
  StickyNote,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { inr } from "@/components/pos/shared/pos-utils";
import { featureDetailsHref } from "@/lib/growth/feature-upgrade";
import { parseCustomerQrCode } from "@/lib/pos/customer-qr.mjs";
import { CustomerQrScanner } from "./customer-qr-scanner";
import { useDiscardGuard } from "./use-discard-guard";
import { ConfirmDialog } from "./confirm-dialog";

export function CustomerPickerDialog({
  open,
  onOpenChange,
  customersEnabled,
  onSelect,
  searchCustomers,
  qrEnabled = false,
  findCustomerById = null,
  /*
   * The optional order details this bill can carry - where it happens,
   * when, and any note. They live on the WORKSPACE's order state (the same
   * state the order card shows), so editing them here or there is one
   * truth. A connected customer's directory address is never copied over
   * it: the address is a fact about this ORDER, not about the person.
   */
  posAddress = "",
  onPosAddressChange = null,
  posSchedule = "",
  onPosScheduleChange = null,
  posNotes = "",
  onPosNotesChange = null,
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  // Only the manual-entry rows are local; the order details below edit the
  // workspace state directly and remain as pending changes on the register.
  const dirty = Boolean(name.trim() || phone.trim());
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults([]);
      setName("");
      setPhone("");
    }
  }, [open]);

  useEffect(() => {
    if (!open || !customersEnabled) return;

    let active = true;
    const timer = window.setTimeout(
      async () => {
        setLoading(true);
        const list = await searchCustomers(query);
        if (active) {
          setResults(list);
          setLoading(false);
        }
      },
      query ? 250 : 0,
    );

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query, customersEnabled, searchCustomers]);

  /* Resolve a scanned customer QR and put that customer on the bill. */
  const pickScannedCode = async (code) => {
    const id = parseCustomerQrCode(code);

    if (!id) {
      toast.error("That is not a customer QR code");
      return;
    }

    const customer = await findCustomerById?.(id);

    if (!customer) {
      toast.error("No customer matches that QR code");
      return;
    }

    onSelect(customer);
    onOpenChange(false);
    toast.success(`Added ${customer.name || customer.phone || "customer"}`);
  };

  /*
   * Nothing in the directory matched what was typed: put it on the bill as a
   * new customer (a number becomes the phone, anything else the name). The
   * customer record is created when the bill is saved, as with the form below.
   */
  const addFromSearch = () => {
    const typed = query.trim();
    const digits = typed.replace(/\D/g, "");
    const isPhone = digits.length >= 6 && /^[+\d\s()-]+$/.test(typed);
    const parsed = isPhone ? parsePhoneNumberFromString(typed, "IN") : null;

    onSelect({
      id: null,
      name: isPhone ? "" : typed,
      phone: isPhone
        ? parsed?.number || (typed.startsWith("+") ? `+${digits}` : digits)
        : "",
      points: 0,
      walletBalance: 0,
    });
    onOpenChange(false);
    toast.success(`Added ${isPhone ? typed : `“${typed}”`} to the bill`);
  };

  const addManual = () => {
    if (!name.trim() && !phone.trim()) {
      toast.error("Enter a name or phone number");
      return;
    }

    onSelect({
      id: null,
      name: name.trim(),
      phone: phone.trim(),
      points: 0,
      walletBalance: 0,
    });
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add customer</DialogTitle>
          <DialogDescription>
            Search the directory or enter a new name and phone. A customer
            record is created automatically when the bill is saved.
          </DialogDescription>
        </DialogHeader>

        {customersEnabled ? (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={query}
                onChange={(event) => {
                  const value = event.target.value;

                  /* A hardware scanner types the code and presses Enter. */
                  if (qrEnabled && parseCustomerQrCode(value)) {
                    pickScannedCode(value);
                    return;
                  }

                  setQuery(value);
                }}
                placeholder={
                  qrEnabled
                    ? "Search name, phone or email, or scan a QR"
                    : "Search name, phone or email"
                }
                className={`h-10 pl-9 ${qrEnabled ? "pr-24" : ""}`}
              />
              {qrEnabled && <CustomerQrScanner compact onCode={pickScannedCode} />}
            </div>

            <div className="max-h-[280px] space-y-1 overflow-y-auto">
              {loading ? (
                <div className="flex justify-center py-8 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : results.length ? (
                results.map((customer) => (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => {
                      onSelect(customer);
                      onOpenChange(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2 py-2 text-left transition hover:border-primary/10 hover:bg-primary/5/60"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-bold text-muted-foreground">
                      {(customer.name || customer.phone || "C")
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-foreground">
                        {customer.name || "Unnamed customer"}
                      </span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {customer.phone || "No phone"}
                        {customer.membershipName
                          ? ` · ${customer.membershipName}`
                          : ""}
                      </span>
                    </span>
                    <span className="text-right text-[10px] text-muted-foreground">
                      <span className="block font-semibold text-muted-foreground">
                        {inr(customer.walletBalance)}
                      </span>
                      <span>{Number(customer.points || 0)} pts</span>
                    </span>
                  </button>
                ))
              ) : (
                query.trim() ? (
                  <button
                    type="button"
                    onClick={addFromSearch}
                    className="flex w-full items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-3 text-left transition hover:bg-primary/10"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <UserPlus className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-foreground">
                        Add customer
                      </span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        No match for “{query.trim()}”. Tap to add them to
                        the bill as a new customer.
                      </span>
                    </span>
                  </button>
                ) : (
                  <p className="py-5 text-center text-xs text-muted-foreground">
                    No customers yet
                  </p>
                )
              )}
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
            <p className="text-[11px] text-muted-foreground">
              Customer directory is not enabled. You can still add a name and
              phone to this bill.
            </p>
            <Link
              href={featureDetailsHref("customers")}
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
            >
              See how Customers helps
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        )}

        <div className="border-t border-border pt-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            New customer
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name"
              className="h-9"
            />
            <PhoneInput value={phone} onChange={setPhone} />
          </div>

          {/*
            The optional BILL details, same as the New Order dialog on the
            Orders page. They edit the order state directly (the fields on
            the order card and these stay in sync), so neither closing this
            dialog nor skipping "Use customer" can lose them.
          */}
          <div className="mt-2 grid gap-2">
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={posAddress}
                onChange={(event) => onPosAddressChange?.(event.target.value)}
                maxLength={300}
                placeholder="Booking address / location (optional)"
                className="h-9 pl-8 text-xs"
              />
            </div>

            <div className="relative">
              <CalendarClock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="datetime-local"
                value={posSchedule}
                onChange={(event) => onPosScheduleChange?.(event.target.value)}
                className="h-9 pl-8 text-xs"
              />
            </div>

            <div className="relative">
              <StickyNote className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={posNotes}
                onChange={(event) => onPosNotesChange?.(event.target.value)}
                maxLength={300}
                placeholder="Note (optional)"
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={requestClose}>
            Skip
          </Button>
          <Button type="button" onClick={addManual} className="primary-solid">
            <UserPlus className="mr-1.5 h-4 w-4" />
            Use customer
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Skip adding this customer?"
          description="The name and phone you entered will not be added to this sale."
          confirmLabel="Skip"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}
