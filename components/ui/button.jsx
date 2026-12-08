"use client";

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        primary:
          "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        danger:
          "bg-danger text-danger-foreground hover:bg-danger/90",
        outline:
          "border border-input bg-background text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        tertiary:
          "text-foreground hover:bg-muted hover:text-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function containsSpinner(node) {
  if (!node) return false;
  if (Array.isArray(node)) return node.some(containsSpinner);

  if (React.isValidElement(node)) {
    const className = node.props?.className;
    if (typeof className === "string" && className.includes("animate-spin")) {
      return true;
    }

    if (node.props?.children) return containsSpinner(node.props.children);
  }

  return false;
}

const Button = React.forwardRef(
  ({
    className,
    variant,
    size,
    asChild = false,
    onClick,
    disabled,
    children,
    loadingText = "Please wait...",
    ...props
  }, ref) => {
    const Comp = asChild ? Slot : "button";
    const [pending, setPending] = React.useState(false);
    const pendingRef = React.useRef(false);

    const handleClick = React.useCallback((event) => {
      if (pendingRef.current || disabled) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      const result = onClick?.(event);

      if (!result || typeof result.then !== "function") return result;

      pendingRef.current = true;
      setPending(true);

      return Promise.resolve(result).finally(() => {
        pendingRef.current = false;
        setPending(false);
      });
    }, [disabled, onClick]);

    const showSpinner = pending && !asChild && !containsSpinner(children);

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        onClick={handleClick}
        disabled={asChild ? undefined : disabled || pending}
        aria-disabled={asChild && (disabled || pending) ? true : undefined}
        aria-busy={pending || undefined}
        {...props}
      >
        {showSpinner ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {loadingText || children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
)
Button.displayName = "Button"

export { Button, buttonVariants }
