"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";

export default function Modal({ children, onClose, maxWidth = "max-w-2xl" }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close modal"
        className="absolute inset-0 /50 cursor-default bg-primary text-primary-foreground hover:bg-primary/90"
        onClick={onClose}
      />

      <motion.div
        initial={{
          opacity: 0,
          scale: 0.96,
          y: 10,
        }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
        }}
        role="dialog"
        aria-modal="true"
        className={`relative bg-white rounded-2xl shadow-2xl w-full ${maxWidth} max-h-[90vh] overflow-y-auto p-6`}
      >
        {children}
      </motion.div>
    </div>
  );
}
