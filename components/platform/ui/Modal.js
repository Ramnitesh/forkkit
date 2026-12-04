"use client";

import AppModal from "@/components/ui/modal";

/**
 * Platform admin modals share the application-wide modal shell so the
 * sticky header, scrollable body and sticky footer look the same
 * everywhere.
 */
export default function Modal({ maxWidth = "max-w-2xl", ...props }) {
  return <AppModal maxWidth={maxWidth} {...props} />;
}

export { Modal };
