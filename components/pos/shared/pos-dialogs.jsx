"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Camera,
  CalendarClock,
  Check,
  CircleAlert,
  History,
  Loader2,
  MapPin,
  MessageCircle,
  Plus,
  Printer,
  ReceiptText,
  ScanLine,
  Search,
  Split,
  StickyNote,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  inr,
  isBookingMode,
  paymentLabel,
  recordKindLabel,
  recordTypeLabel,
} from "@/components/pos/shared/pos-utils";
import { formatDateTime } from "@/lib/utils";
import { loadOrderEvents } from "@/lib/pos/api";
import {
  buildInvoiceShareUrl,
  withInvoiceReturnTo,
} from "@/lib/invoice-share";
import { buildWhatsAppUrl, openExternalUrl, whatsappNumber } from "@/lib/phone";
import {
  DEFAULT_INVOICE_WHATSAPP_MESSAGE,
  formatInvoiceWhatsAppMessage,
} from "@/lib/payment-settings";
import { getOrderStatusLabel } from "@/lib/order-status";
import { getStatusLabel, kindForMode } from "@/lib/order-status-config";
import { featureDetailsHref } from "@/lib/feature-upgrade";

/*
 * Register dialogs hold their in-progress rows in local state. Cancel,
 * Escape and a backdrop click used to drop them silently, so every dialog
 * that takes input asks once before discarding. Explicit commits (Use
 * customer, Add item, Apply, Use split) call onOpenChange(false) directly
 * and skip the guard - those are deliberate actions, not accidents.
 */
function useDiscardGuard(open, dirty, onClose) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) setConfirmOpen(false);
  }, [open]);

  const requestClose = useCallback(() => {
    if (dirty && !confirmOpen) {
      setConfirmOpen(true);
      return;
    }

    setConfirmOpen(false);
    onClose();
  }, [confirmOpen, dirty, onClose]);

  return { requestClose, confirmOpen, setConfirmOpen };
}

export function CustomerPickerDialog({
  open,
  onOpenChange,
  customersEnabled,
  onSelect,
  searchCustomers,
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
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, phone or email"
                className="h-10 pl-9"
              />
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
                <p className="py-5 text-center text-xs text-muted-foreground">
                  {query ? "No matching customers" : "No customers yet"}
                </p>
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

export function CustomItemDialog({ open, onOpenChange, onAdd }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");
  const [notes, setNotes] = useState("");

  const dirty = Boolean(
    name.trim() || price.trim() || String(qty).trim() !== "1" || notes.trim(),
  );
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  useEffect(() => {
    if (!open) {
      setName("");
      setPrice("");
      setQty("1");
      setNotes("");
    }
  }, [open]);

  const submit = () => {
    const amount = Number(price);

    if (!name.trim() || !Number.isFinite(amount) || amount < 0) {
      toast.error("Enter an item name and a valid price");
      return;
    }

    onAdd({
      productId: `custom-${Date.now()}`,
      name: name.trim(),
      unitPrice: amount,
      qty: Math.max(1, Math.floor(Number(qty) || 1)),
      notes: notes.trim(),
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
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Custom item</DialogTitle>
          <DialogDescription>
            Add something that is not in the catalog.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Item name"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder="Price"
            />
            <Input
              type="number"
              min="1"
              step="1"
              value={qty}
              onChange={(event) => setQty(event.target.value)}
              placeholder="Qty"
            />
          </div>
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Note (optional)"
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={requestClose}>
            Cancel
          </Button>
          <Button type="button" onClick={submit}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add item
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this item?"
          description="The item details you entered will not be added to the bill."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}

export function DiscountDialog({
  open,
  onOpenChange,
  maximum = 0,
  current = 0,
  onApply,
}) {
  const [mode, setMode] = useState("percent");
  const [value, setValue] = useState("");

  const dirty = Boolean(String(value).trim());
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  useEffect(() => {
    if (open) {
      setMode("percent");
      setValue("");
    }
  }, [open]);

  const amount = useMemo(() => {
    const number = Number(value);

    if (!Number.isFinite(number) || number <= 0) return 0;

    return mode === "percent"
      ? Math.min(maximum, Math.round(((maximum * number) / 100) * 100) / 100)
      : Math.min(maximum, Math.round(number * 100) / 100);
  }, [mode, value, maximum]);

  const apply = () => {
    onApply(amount);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Order discount</DialogTitle>
          <DialogDescription>
            Applies after membership discount. Maximum {inr(maximum)} on this
            bill.
          </DialogDescription>
        </DialogHeader>

        <div className="flex rounded-xl border border-border p-1">
          <button
            type="button"
            onClick={() => setMode("percent")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${mode === "percent" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            Percentage
          </button>
          <button
            type="button"
            onClick={() => setMode("flat")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${mode === "flat" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            Flat amount
          </button>
        </div>

        <Input
          autoFocus
          type="number"
          min="0"
          step="0.01"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={mode === "percent" ? "Discount %" : "Discount amount"}
        />

        <div className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">Discount</span>
          <span className="font-bold text-success">-{inr(amount)}</span>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onApply(0);
              onOpenChange(false);
            }}
          >
            Remove
          </Button>
          <Button type="button" onClick={apply}>
            Apply discount
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this discount?"
          description="The discount you entered will not be applied to this bill."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}

export function BarcodeDialog({
  open,
  onOpenChange,
  products,
  barcodeEnabled,
  onScan,
}) {
  const [value, setValue] = useState("");
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const scannerRef = useRef(null);
  const regionId = "pos-barcode-camera";

  const dirty = Boolean(value.trim());
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  useEffect(() => {
    if (!open) {
      setValue("");
      setScanning(false);
      setCameraError(null);
      scannerRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !scanning) return;

    let cancelled = false;

    const start = async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");

        if (cancelled) return;

        const scanner = new Html5Qrcode(regionId);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 140 } },
          async (decoded) => {
            try {
              await scanner.stop();
            } catch {
              /* ignore */
            }
            try {
              scanner.clear();
            } catch {
              /* ignore */
            }
            setScanning(false);
            const code = String(decoded || "").trim();

            if (!code) {
              toast.error("Could not read barcode");
              return;
            }

            const match = products.find((product) => {
              const normalizedCode = code
                .trim()
                .replace(/\s+/g, "")
                .toLowerCase();

              return [product?.barcode, product?.id, product?.sku]
                .filter(Boolean)
                .some((field) => {
                  const normalizedField = String(field)
                    .trim()
                    .replace(/\s+/g, "")
                    .toLowerCase();

                  if (!normalizedField || !normalizedCode) return false;
                  if (normalizedField === normalizedCode) return true;

                  if (
                    normalizedField.length >= 3 &&
                    normalizedCode.length >= 3
                  ) {
                    return (
                      normalizedField.includes(normalizedCode) ||
                      normalizedCode.includes(normalizedField)
                    );
                  }

                  return false;
                });
            });

            if (!match) {
              toast.error("No product matches that barcode");
              setValue(code);
              return;
            }

            setValue(code);
            onScan(code);
            onOpenChange(false);
          },
          () => {},
        );
      } catch (error) {
        console.error("Barcode camera error:", error);

        const message = String(error?.message || "");
        const denied =
          error?.name === "NotAllowedError" ||
          error?.name === "PermissionDeniedError" ||
          message.includes("Permission") ||
          message.includes("NotAllowed");

        setCameraError(denied ? "denied" : "failed");
        toast.error(
          denied
            ? "Camera permission blocked - see the steps below"
            : "Could not start the camera",
        );
        setScanning(false);
      }
    };

    start();

    return () => {
      cancelled = true;
      const scanner = scannerRef.current;
      scannerRef.current = null;

      if (scanner) {
        try {
          if (typeof scanner.stop === "function") {
            scanner.stop().catch(() => {});
          }
        } catch {
          /* ignore */
        }
        try {
          if (typeof scanner.clear === "function") {
            scanner.clear();
          }
        } catch {
          /* ignore */
        }
      }
    };
  }, [open, scanning, onScan, onOpenChange]);

  const submit = () => {
    const code = value.trim();

    if (!code) return;

    const match = products.find((product) =>
      [product?.barcode, product?.id, product?.sku]
        .filter(Boolean)
        .some(
          (field) => String(field).trim().toLowerCase() === code.toLowerCase(),
        ),
    );

    if (!match) {
      toast.error("No product matches that barcode");
      return;
    }

    onScan(code);
    setValue("");
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Scan or enter barcode</DialogTitle>
          <DialogDescription>
            {barcodeEnabled
              ? "Use a USB scanner, the camera, or type the code."
              : "Product barcode feature is off. Type a product id to add it."}
          </DialogDescription>
        </DialogHeader>

        <div className="relative overflow-hidden rounded-xl bg-foreground">
          <div
            id={regionId}
            className={`min-h-[190px] w-full ${scanning ? "" : "hidden"}`}
          />
          {!scanning && (
            <div className="flex min-h-[190px] flex-col items-center justify-center text-center text-background/70">
              <Camera className="h-8 w-8" />

              {cameraError === "denied" ? (
                <>
                  <p className="mt-2 text-[11px] font-semibold text-white">
                    Camera permission is blocked
                  </p>

                  <div className="mt-1.5 space-y-0.5 text-[10px] leading-relaxed text-white/60">
                    <p>
                      Tap the lock icon in the address bar, set{" "}
                      <strong className="text-white/80">Camera</strong> to
                      Allow, then try again.
                    </p>
                    <p>
                      iPhone: Settings → Safari → Camera, or Settings → this app
                      → Camera.
                    </p>
                    <p>Camera also needs HTTPS or localhost.</p>
                  </div>
                </>
              ) : (
                <p className="mt-2 text-[11px]">
                  {cameraError === "failed"
                    ? "Camera could not start. Check that no other app is using it."
                    : "Camera is off"}
                </p>
              )}

              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-2 h-7 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                onClick={() => {
                  setCameraError(null);
                  setScanning(true);
                }}
              >
                {cameraError ? "Try again" : "Start camera"}
              </Button>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <Input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            placeholder="Barcode or product id"
          />
          <Button type="button" onClick={submit}>
            <ScanLine className="mr-1.5 h-4 w-4" />
            Add
          </Button>
        </div>

        {scanning && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setScanning(false)}
          >
            Stop camera
          </Button>
        )}

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this scan?"
          description="The barcode you entered has not been added to the bill."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}

export function SplitPaymentDialog({
  open,
  onOpenChange,
  total,
  initial = [],
  onSave,
}) {
  const [rows, setRows] = useState([]);
  const [baseline, setBaseline] = useState("");

  useEffect(() => {
    if (!open) return;

    const startingRows = initial.length
      ? initial.map((row) => ({ ...row, amount: String(row.amount) }))
      : [
          {
            method: "cash",
            amount: String(total),
          },
        ];

    setRows(startingRows);
    setBaseline(JSON.stringify(startingRows));
  }, [open, initial, total]);

  const dirty = JSON.stringify(rows) !== baseline;
  const { requestClose, confirmOpen, setConfirmOpen } = useDiscardGuard(
    open,
    dirty,
    () => onOpenChange(false),
  );

  const allocated = rows.reduce(
    (sum, row) => sum + (Number(row.amount) || 0),
    0,
  );
  const remaining = Math.round((total - allocated) * 100) / 100;

  const updateRow = (index, patch) => {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );
  };

  const save = () => {
    const cleaned = rows
      .map((row) => ({
        method: row.method,
        amount: Math.round((Number(row.amount) || 0) * 100) / 100,
      }))
      .filter((row) => row.amount > 0);

    if (!cleaned.length) {
      toast.error("Add at least one payment");
      return;
    }

    if (Math.abs(remaining) > 0.01) {
      toast.error(
        remaining > 0
          ? `Allocate another ${inr(remaining)}`
          : `Remove ${inr(Math.abs(remaining))}`,
      );
      return;
    }

    onSave(cleaned);
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Split payment</DialogTitle>
          <DialogDescription>
            Split {inr(total)} across multiple methods.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <select
                value={row.method}
                onChange={(event) =>
                  updateRow(index, { method: event.target.value })
                }
                className="h-9 w-28 rounded-lg border border-border bg-card px-2 text-xs"
              >
                {["cash", "upi", "card"].map((method) => (
                  <option key={method} value={method}>
                    {paymentLabel(method)}
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={row.amount}
                onChange={(event) =>
                  updateRow(index, { amount: event.target.value })
                }
                className="h-9 flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() =>
                  setRows((current) =>
                    current.filter((_, rowIndex) => rowIndex !== index),
                  )
                }
                aria-label="Remove payment row"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setRows((current) => [
              ...current,
              { method: "upi", amount: String(Math.max(0, remaining)) },
            ])
          }
          className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border py-2 text-[11px] font-semibold text-muted-foreground hover:border-primary/20 hover:text-primary"
        >
          <Plus className="h-3.5 w-3.5" />
          Add payment
        </button>

        <div className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            {remaining >= 0 ? "Remaining" : "Over"}
          </span>
          <span
            className={
              Math.abs(remaining) < 0.01
                ? "font-bold text-success"
                : "font-bold text-primary"
            }
          >
            {inr(Math.abs(remaining))}
          </span>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={requestClose}>
            Cancel
          </Button>
          <Button type="button" onClick={save}>
            <Split className="mr-1.5 h-4 w-4" />
            Use split
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Discard this split?"
          description="The payment rows you entered will not be used."
          confirmLabel="Discard"
          onConfirm={requestClose}
        />
      </DialogContent>
    </Dialog>
  );
}

export function HeldOrdersDialog({
  open,
  onOpenChange,
  orders,
  statusConfig,
  onRecall,
  onDiscard,
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const stageLabel = useCallback(
    (order) =>
      getStatusLabel(
        statusConfig,
        kindForMode(order?.mode),
        order?.status,
      ) ||
      getOrderStatusLabel(order?.status) ||
      "Pending",
    [statusConfig],
  );

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();

    if (!value) return orders;

    return orders.filter((order) => {
      const customer = order.customer || {};

      return [
        order.token,
        customer.name,
        customer.phone,
        recordKindLabel(order?.mode),
        recordTypeLabel(order?.mode),
        stageLabel(order),
      ].some((field) => String(field || "").toLowerCase().includes(value));
    });
  }, [orders, query, stageLabel]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Held items</DialogTitle>
          <DialogDescription>
            Recall a parked order, booking or appointment. Pending records from
            the list also appear here.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search token, name, phone or type"
            className="h-9 pl-9"
          />
        </div>

        <div className="max-h-[60vh] space-y-1.5 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <History className="h-8 w-8 text-muted-foreground/40" />
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                No held items
              </p>
            </div>
          ) : (
            filtered.map((order) => {
              const customer = order.customer || {};
              const items = Array.isArray(order.items) ? order.items : [];
              const typeLabel = recordKindLabel(order?.mode);
              const stage = stageLabel(order);

              return (
                <div
                  key={order.id}
                  className="flex items-center gap-2 rounded-xl border border-border px-2.5 py-2"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-[10px] font-bold text-primary">
                    {order.token || "—"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1 truncate text-[11px] font-semibold text-foreground">
                      <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                        {typeLabel}
                      </span>
                      <span className="truncate">{customer.name || "Walk-in"}</span>
                      <span className="shrink-0 font-normal text-muted-foreground">
                        · {items.length} items
                      </span>
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {stage}
                      </span>
                      {!isBookingMode(order?.mode) ? (
                        <span> · {recordTypeLabel(order?.mode)}</span>
                      ) : null}
                      <span>
                        {" · "}
                        {new Date(order.createdAt).toLocaleString("en-IN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </span>
                    </p>
                  </div>
                  <span className="text-xs font-bold text-foreground">
                    {inr(order.total)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2 text-[10px]"
                    onClick={() => {
                      if (onRecall(order) !== false) onOpenChange(false);
                    }}
                  >
                    Recall
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="h-7 w-7"
                    onClick={() => onDiscard(order)}
                    aria-label="Discard held item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function OrderActivityDialog({ open, onOpenChange, orderId }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !orderId) {
      setEvents([]);
      setError("");
      setLoading(false);
      return;
    }

    let active = true;

    setLoading(true);
    setError("");

    loadOrderEvents(orderId)
      .then((list) => {
        if (active) setEvents(list);
      })
      .catch((err) => {
        if (active) {
          setEvents([]);
          setError(err.message || "Could not load activity");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, orderId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4" />
            Order activity
          </DialogTitle>
          <DialogDescription>
            Every recorded change on this order, newest first.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading activity…
          </div>
        ) : error ? (
          <p className="rounded-lg border border-danger/20 bg-danger-surface px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <History className="h-8 w-8 text-muted-foreground/40" />
            <p className="mt-2 text-xs text-muted-foreground">
              No activity recorded for this order yet.
            </p>
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto pr-1">
            <ol className="relative ml-2 space-y-3 border-l border-border pl-4">
              {events.map((event) => {
                const walletRefunded = Number(
                  event.detail?.generalWalletRefunded || 0,
                );
                const membershipReturned = Number(
                  event.detail?.membershipCreditReturned || 0,
                );

                return (
                  <li key={event.id} className="relative">
                    <span
                      className={[
                        "absolute -left-[22px] top-1 h-2 w-2 rounded-full ring-4 ring-white",
                        event.eventType === "created"
                          ? "bg-primary"
                          : event.eventType === "status_changed"
                            ? "bg-success"
                            : event.eventType === "payment_changed"
                              ? "bg-warning"
                              : event.eventType === "record_reset"
                                ? "bg-danger"
                                : "bg-muted-foreground",
                      ].join(" ")}
                    />

                    <p className="text-xs font-medium text-foreground">
                      {event.summary || "Order updated"}
                    </p>

                    {event.eventType === "record_reset" &&
                      (walletRefunded > 0 || membershipReturned > 0) && (
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {walletRefunded > 0 && (
                            <>{inr(walletRefunded)} to the wallet</>
                          )}
                          {walletRefunded > 0 && membershipReturned > 0 && (
                            <> · </>
                          )}
                          {membershipReturned > 0 && (
                            <>{inr(membershipReturned)} of membership credit</>
                          )}
                        </p>
                      )}

                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {event.changedByName || "System"}
                      {event.createdAt
                        ? ` · ${formatDateTime(event.createdAt)}`
                        : ""}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function PaymentSuccessDialog({
  open,
  onOpenChange,
  order,
  onPrintSlip,
  printing,
  tenantSlug,
  invoiceMessage,
  showUpiProof = false,
  onProofUploaded,
  statusConfig,
  statusMode,
}) {
  const invoiceToken = order?.invoiceNumber || order?.invoiceId;
  const resolvedTenantSlug = tenantSlug || order?.tenantSlug || "";

  const invoiceUrl =
    resolvedTenantSlug && invoiceToken
      ? `/t/${resolvedTenantSlug}/invoice/${encodeURIComponent(invoiceToken)}`
      : invoiceToken
        ? `/api/tenant/invoice/${encodeURIComponent(invoiceToken)}`
        : null;

  const sharePath = buildInvoiceShareUrl(
    resolvedTenantSlug,
    order?.invoiceId,
    order?.invoiceNumber || order?.invoiceId,
  );
  const invoiceHref =
    sharePath && typeof window !== "undefined"
      ? `${window.location.origin}${sharePath}`
      : sharePath;
  const customerPhone = whatsappNumber(order?.customer?.phone);

  const openInvoice = () => {
    if (!invoiceToken) return;
    const href =
      invoiceUrl && resolvedTenantSlug
        ? `${new URL(invoiceUrl, window.location.origin).href}?print=1`
        : `${window.location.origin}/t/invoice/${encodeURIComponent(invoiceToken)}?print=1`;
    window.location.assign(withInvoiceReturnTo(href));
  };

  const sendWhatsAppInvoice = () => {
    if (!invoiceHref) return;

    const name = order?.customer?.name || "Customer";
    const invoiceLabel = order?.invoiceNumber || order?.invoiceId || "Invoice";
    const message = formatInvoiceWhatsAppMessage(
      invoiceMessage || DEFAULT_INVOICE_WHATSAPP_MESSAGE,
      {
        customerName: name,
        invoiceNumber: invoiceLabel,
        total: inr(order?.total),
        invoiceLink: new URL(invoiceHref, window.location.origin).href,
      },
    );
    const url = buildWhatsAppUrl(order?.customer?.phone, message);
    if (!openExternalUrl(url)) window.location.assign(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm text-center">
        <DialogHeader>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-surface text-success">
            <Check className="h-6 w-6" />
          </div>
          <DialogTitle className="mt-2 text-center">
            Payment received
          </DialogTitle>
          <DialogDescription className="text-center">
            Token {order?.token || "—"} • {inr(order?.total)}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl bg-muted px-3 py-2 text-left text-[11px] text-muted-foreground">
          <div className="flex justify-between">
            <span>Order</span>
            <span className="font-semibold text-foreground">
              {String(order?.id || "").slice(0, 8)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Customer</span>
            <span className="font-semibold text-foreground">
              {order?.customer?.name || "Walk-in"}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Order status</span>
            <span className="font-semibold text-foreground">
              {getStatusLabel(
                statusConfig,
                kindForMode(statusMode || order?.mode),
                order?.status,
              ) ||
                getOrderStatusLabel(order?.status) ||
                "Pending"}
            </span>
          </div>
          {order?.invoiceNumber && (
            <div className="flex justify-between">
              <span>Invoice</span>
              <span className="font-semibold text-foreground">
                {order.invoiceNumber}
              </span>
            </div>
          )}
        </div>

        {showUpiProof && order?.id ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-left">
            <p className="mb-1.5 text-[11px] font-semibold text-emerald-800">
              UPI payment screenshot
            </p>

            <PaymentProofUpload
              mode="business"
              orderId={order.id}
              value={order.paymentScreenshot || ""}
              onChange={onProofUploaded}
              compact
            />
          </div>
        ) : null}

        <DialogFooter className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 px-2 text-[11px]"
            onClick={onPrintSlip}
            disabled={printing}
          >
            <Printer className="mr-1 h-3.5 w-3.5 shrink-0" />
            Payment slip
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-9 px-2 text-[11px]"
            onClick={openInvoice}
            disabled={!order?.invoiceId}
          >
            <ReceiptText className="mr-1 h-3.5 w-3.5 shrink-0" />
            View invoice
          </Button>
        </DialogFooter>
        <Button
          type="button"
          className="mt-2 h-9 w-full bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90 disabled:opacity-50"
          onClick={sendWhatsAppInvoice}
          disabled={!invoiceHref}
        >
          <MessageCircle className="mr-1.5 h-4 w-4" />
          {customerPhone
            ? "Send invoice on WhatsApp"
            : "Share invoice on WhatsApp"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="mt-1 h-8 w-full"
          onClick={() => onOpenChange(false)}
        >
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function PosErrorDialog({ open, onOpenChange, message }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-surface text-danger">
          <CircleAlert className="h-6 w-6" />
        </div>
        <DialogTitle className="text-center">Could not complete</DialogTitle>
        <DialogDescription className="text-center">{message}</DialogDescription>
        <Button type="button" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/*
 * In-register confirmation, replacing the browser window.confirm(): same
 * two-step safety, but styled like every other register dialog and
 * reachable on touch screens (where native prompts are awkward).
 * `onConfirm` is stored caller-side (pos-workspace keeps the action in state),
 * so this stays a dumb shell.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  onConfirm,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CircleAlert className="h-4 w-4 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <DialogFooter className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
