"use client";

import { useRef } from "react";
import { Eye, EyeOff } from "lucide-react";

const PIN_LENGTH = 4;

export function PinInput({
  id,
  label,
  value,
  onChange,
  visible,
  onVisibleChange,
  disabled = false,
  autoComplete = "new-password",
  length = PIN_LENGTH,
}) {
  const inputRefs = useRef([]);
  const digits = value.padEnd(length, "").slice(0, length);

  const updateDigit = (index, input) => {
    const entered = input.replace(/\D/g, "");
    if (!entered) {
      const next = digits.split("");
      next[index] = "";
      onChange(next.join("").replace(/\s/g, ""));
      return;
    }

    const next = digits.split("");
    const pasted = entered.slice(0, length - index);
    pasted.split("").forEach((digit, offset) => {
      next[index + offset] = digit;
    });
    onChange(next.join("").replace(/\s/g, ""));
    inputRefs.current[Math.min(index + pasted.length, length - 1)]?.focus();
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    event.preventDefault();
    onChange(pasted);
    inputRefs.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={`${id}-0`} className="text-sm font-medium">
          {label}
        </label>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onVisibleChange(!visible)}
          disabled={disabled}
          aria-label={visible ? "Hide PIN" : "Show PIN"}
          aria-pressed={visible}
          className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <div className="flex justify-center gap-1.5 sm:gap-2" onPaste={handlePaste}>
        {Array.from({ length }, (_, index) => (
          <input
            key={index}
            ref={(element) => {
              inputRefs.current[index] = element;
            }}
            id={`${id}-${index}`}
            type={visible ? "text" : "password"}
            inputMode="numeric"
            autoComplete={index === 0 ? autoComplete : "off"}
            maxLength={1}
            value={digits[index] || ""}
            disabled={disabled}
            onChange={(event) => updateDigit(index, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digits[index] && index > 0) {
                inputRefs.current[index - 1]?.focus();
              } else if (event.key === "ArrowLeft" && index > 0) {
                inputRefs.current[index - 1]?.focus();
              } else if (event.key === "ArrowRight" && index < length - 1) {
                inputRefs.current[index + 1]?.focus();
              }
            }}
            aria-label={`${label}, digit ${index + 1}`}
            className="h-11 min-w-0 w-10 rounded-md border border-input bg-background text-center text-lg font-semibold shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring sm:w-12"
          />
        ))}
      </div>
    </div>
  );
}
