"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";
import { titleChildren } from "@/lib/core/title-case.mjs";

/**
 * Shared modal shell.
 *
 * Every modal keeps the same frame: a sticky header with the title and a
 * close button, a scrollable body, and a sticky footer. Forms get the
 * default Cancel / Save Changes pair; read-only modals can pass their own
 * buttons through the `footer` prop.
 */
const sheetWidth = (maxWidth = "") =>
  String(maxWidth)
    .split(" ")
    .filter(Boolean)
    .map((name) => (name.includes(":") ? name : `sm:${name}`))
    .join(" ");

/* A string that changes whenever a field's value, a toggle, or the set of rows changes. */
function snapshotBody(root) {
  const parts = [String(root.getElementsByTagName("*").length)];

  root
    .querySelectorAll('input,textarea,select,[role="switch"],[role="checkbox"],[role="radio"],[role="combobox"]')
    .forEach((el) => {
      if (el.type === "file") {
        parts.push(Array.from(el.files || [], (file) => file.name).join(","));
      } else if (el.matches("input,textarea,select")) {
        parts.push(`${el.value}|${el.checked ? 1 : 0}`);
      } else {
        parts.push(`${el.getAttribute("aria-checked") || el.getAttribute("data-state") || ""}|${el.textContent}`);
      }
    });

  return parts.join("\u0001");
}

export default function Modal({
  open = true,
  onClose,
  onOpenChange,
  title,
  description,
  headerRight,
  children,
  footer,
  maxWidth = "max-w-2xl",
  /* "sheet" (default): a bottom sheet on phones, a full-height right panel on desktop. "center": a centred dialog. */
  placement = "sheet",
  className,
  layerClass = "z-[100]",
  bodyClassName,
  headerClassName,
  footerClassName,
  showClose = true,
  closeDisabled = false,
  closeOnBackdrop = true,
  onSave,
  onCancel,
  saving = false,
  saveLabel = "Save Changes",
  cancelLabel = "Cancel",
  saveDisabled = false,
  /* Edit forms: keep Save disabled until something in the body differs from how it opened. */
  requireChanges = false,
  saveType = "button",
  formId,
}) {
  const handleOpenChange = React.useCallback(
    (nextOpen) => {
      onOpenChange?.(nextOpen);

      if (!nextOpen && !closeDisabled) {
        onClose?.();
      }
    },
    [closeDisabled, onClose, onOpenChange],
  );

  const handleBackdropClick = React.useCallback(
    (event) => {
      if (!closeOnBackdrop || closeDisabled) return;

      if (event.target === event.currentTarget) {
        onClose?.();
      }
    },
    [closeDisabled, closeOnBackdrop, onClose],
  );

  /* The body renders inside a portal after the first pass, so track the node in state. */
  const [bodyNode, setBodyNode] = React.useState(null);
  const [changed, setChanged] = React.useState(false);

  React.useEffect(() => {
    if (!open || !requireChanges) {
      setChanged(false);
      return undefined;
    }

    const node = bodyNode;
    if (!node) return undefined;

    let baseline = null;
    let frame = 0;

    const check = () => {
      frame = 0;
      if (baseline === null) return;
      setChanged(snapshotBody(node) !== baseline);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };

    /* Let the form fill itself before taking the "unchanged" picture. */
    const timer = setTimeout(() => {
      baseline = snapshotBody(node);
      setChanged(false);
    }, 200);

    const observer = new MutationObserver(schedule);
    observer.observe(node, { subtree: true, childList: true, attributes: true, characterData: true });
    node.addEventListener("input", schedule, true);
    node.addEventListener("change", schedule, true);

    return () => {
      clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      node.removeEventListener("input", schedule, true);
      node.removeEventListener("change", schedule, true);
    };
  }, [open, requireChanges, bodyNode]);

  const savePendingRef = React.useRef(false);
  const [savePending, setSavePending] = React.useState(false);
  const isSaving = saving || savePending;

  const handleSave = React.useCallback((event) => {
    if (savePendingRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    const result = onSave?.(event);

    if (!result || typeof result.then !== "function") return result;

    savePendingRef.current = true;
    setSavePending(true);

    return Promise.resolve(result).finally(() => {
      savePendingRef.current = false;
      setSavePending(false);
    });
  }, [onSave]);

  /* Phones: drag the header (or grabber) down to close a bottom sheet. */
  const sheetRef = React.useRef(null);
  const drag = React.useRef(null);
  const swipeable = placement === "sheet" && !closeDisabled;

  const onDragStart = (event) => {
    if (!swipeable || event.target.closest("button") || window.innerWidth >= 640) return;
    drag.current = { y: event.clientY, dy: 0 };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (sheetRef.current) sheetRef.current.style.transition = "none";
  };

  const onDragMove = (event) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, event.clientY - drag.current.y);
    if (sheetRef.current) sheetRef.current.style.transform = `translateY(${drag.current.dy}px)`;
  };

  const onDragEnd = () => {
    if (!drag.current) return;
    const { dy } = drag.current;
    drag.current = null;
    const node = sheetRef.current;
    if (!node) return;
    node.style.transition = "transform 150ms ease-out";
    if (dy > 100) {
      onClose?.();
    } else {
      node.style.transform = "";
    }
  };

  const defaultFooter = (
    <>
      <button
        type="button"
        onClick={onCancel || onClose}
        disabled={isSaving}
        className="h-10 rounded-xl border border-input bg-secondary px-4 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {cancelLabel}
      </button>

      <button
        type={saveType}
        form={formId}
        onClick={handleSave}
        title={requireChanges && !changed ? "No changes to save" : undefined}
        disabled={isSaving || saveDisabled || (requireChanges && !changed) || (!onSave && saveType === "button")}
        className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSaving ? "Saving..." : saveLabel}
      </button>
    </>
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          onClick={handleBackdropClick}
          className={cn("fixed inset-0 bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0", layerClass)}
        />

        <DialogPrimitive.Content
          ref={sheetRef}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          className={cn(
            placement === "sheet"
              ? "fixed inset-x-0 bottom-0 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-background p-0 shadow-2xl duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom sm:inset-y-0 sm:left-auto sm:right-0 sm:h-dvh sm:max-h-none sm:rounded-none sm:rounded-l-2xl sm:data-[state=closed]:slide-out-to-right sm:data-[state=open]:slide-in-from-right"
              : "fixed left-1/2 top-1/2 flex max-h-[90dvh] w-[calc(100vw-1rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-background p-0 shadow-2xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:w-full",
            layerClass,
            /* On a sheet, phones use the full width; maxWidth only applies from sm up. */
            placement === "sheet" ? sheetWidth(maxWidth) : maxWidth,
            className,
          )}
        >
          {/* Sticky header: title + close button on every modal. */}
          <div
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            style={swipeable ? { touchAction: "none" } : undefined}
            className={cn(
              "sticky top-0 z-10 flex shrink-0 items-start justify-between gap-4 border-b bg-background px-5 py-4 sm:px-6",
              headerClassName,
            )}
          >
            {swipeable && (
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-muted-foreground/30 sm:hidden"
              />
            )}
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-lg font-bold leading-tight text-foreground">
                {titleChildren(title) || "Dialog"}
              </DialogPrimitive.Title>

              {description ? (
                <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
                  {description}
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">
                  {title || "Dialog"}
                </DialogPrimitive.Description>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {headerRight}

              {showClose && (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={closeDisabled}
                  aria-label="Close modal"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-input bg-secondary text-secondary-foreground transition-colors hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable body. */}
          <div
            ref={setBodyNode}
            className={cn(
              "min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 py-5 [-ms-overflow-style:none] [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden",
              bodyClassName,
            )}
          >
            {children}
          </div>

          {/* Sticky footer: default Cancel / Save, or a custom footer. */}
          {footer !== null && (
            <div
              className={cn(
                "sticky bottom-0 z-10 flex shrink-0 flex-wrap items-center justify-end gap-3 border-t bg-background px-5 py-4 sm:px-6",
                footerClassName,
              )}
            >
              {footer !== undefined ? footer : defaultFooter}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
